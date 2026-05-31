import express from 'express'
import cors from 'cors'
import OpenAI from 'openai'
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

dotenv.config()

const app = express()

app.use(cors())
app.use(express.json())

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('MongoDB connected')
  })
  .catch((error) => {
    console.log('MongoDB connection error:', error)
  })

const client = new OpenAI({
  baseURL: 'https://api.deepseek.com',
  apiKey: process.env.DEEPSEEK_API_KEY
})

const userSchema = new mongoose.Schema({
  username: String,
  email: String,
  password: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
})

const User = mongoose.model('User', userSchema)

const chatSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  title: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
})

const Chat = mongoose.model('Chat', chatSchema)

const messageSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  chatId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Chat'
  },
  role: String,
  content: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
})

const Message = mongoose.model('Message', messageSchema)

const auth = async (req, res, next) => {
  try {
    const token = req.headers.authorization

    if (!token) {
      return res.status(401).json({
        error: '未登录'
      })
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    req.userId = decoded.userId

    next()
  } catch (error) {
    console.log(error)

    res.status(401).json({
      error: 'Token无效'
    })
  }
}

app.get('/', (req, res) => {
  res.send('Hello Express Server!')
})

app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body

    const existingUser = await User.findOne({
      email
    })

    if (existingUser) {
      return res.status(400).json({
        error: '邮箱已存在'
      })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const user = await User.create({
      username,
      email,
      password: hashedPassword
    })

    res.json({
      message: '注册成功',
      user
    })
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '注册失败'
    })
  }
})

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body

    const user = await User.findOne({
      email
    })

    if (!user) {
      return res.status(400).json({
        error: '用户不存在'
      })
    }

    const isMatch = await bcrypt.compare(password, user.password)

    if (!isMatch) {
      return res.status(400).json({
        error: '密码错误'
      })
    }

    const token = jwt.sign(
      {
        userId: user._id
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '7d'
      }
    )

    res.json({
      message: '登录成功',
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    })
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '登录失败'
    })
  }
})

app.get('/api/user', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId)

    if (!user) {
      return res.status(404).json({
        error: '用户不存在'
      })
    }

    res.json({
      id: user._id,
      username: user.username,
      email: user.email
    })
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '获取用户失败'
    })
  }
})

app.get('/api/chats', auth, async (req, res) => {
  try {
    const chats = await Chat.find({
      userId: req.userId
    }).sort({
      updatedAt: -1
    })

    res.json(chats)
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '获取聊天列表失败'
    })
  }
})

app.post('/api/chats', auth, async (req, res) => {
  try {
    const chat = await Chat.create({
      userId: req.userId,
      title: '新对话'
    })

    res.json(chat)
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '创建聊天失败'
    })
  }
})

app.get('/api/messages/:chatId', auth, async (req, res) => {
  try {
    const { chatId } = req.params

    const chat = await Chat.findOne({
      _id: chatId,
      userId: req.userId
    })

    if (!chat) {
      return res.status(404).json({
        error: '聊天不存在'
      })
    }

    const messages = await Message.find({
      chatId,
      userId: req.userId
    }).sort({
      createdAt: 1
    })

    res.json(messages)
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '获取消息失败'
    })
  }
})

app.post('/api/chat', auth, async (req, res) => {
  try {
    const { message, chatId } = req.body

    if (!message || message.trim() === '') {
      return res.status(400).json({
        reply: '消息不能为空'
      })
    }

    let chat

    if (chatId) {
      chat = await Chat.findOne({
        _id: chatId,
        userId: req.userId
      })
    }

    if (!chat) {
      chat = await Chat.create({
        userId: req.userId,
        title: message.slice(0, 20),
        updatedAt: new Date()
      })
    }

    await Message.create({
      userId: req.userId,
      chatId: chat._id,
      role: 'user',
      content: message
    })

    const historyMessages = await Message.find({
      chatId: chat._id,
      userId: req.userId
    }).sort({
      createdAt: 1
    })

    const aiMessages = historyMessages.map((msg) => ({
      role: msg.role,
      content: msg.content
    }))

    const response = await client.chat.completions.create({
      model: 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content:
            '你是一名机械工程导师，回答专业、清晰、耐心，适合零基础学生学习。'
        },
        ...aiMessages
      ]
    })

    const aiReply = response.choices[0].message.content

    await Message.create({
      userId: req.userId,
      chatId: chat._id,
      role: 'assistant',
      content: aiReply
    })

    chat.updatedAt = new Date()

    if (chat.title === '新对话') {
      chat.title = message.slice(0, 20)
    }

    await chat.save()

    res.json({
      reply: aiReply,
      chatId: chat._id,
      title: chat.title
    })
  } catch (error) {
    console.log(error)

    res.status(500).json({
      reply: '后端出错了，请检查 API Key、MongoDB 或网络。'
    })
  }
})

app.delete('/api/chats/:chatId', auth, async (req, res) => {
  try {
    const { chatId } = req.params

    const chat = await Chat.findOne({
      _id: chatId,
      userId: req.userId
    })

    if (!chat) {
      return res.status(404).json({
        error: '聊天不存在'
      })
    }

    await Message.deleteMany({
      chatId,
      userId: req.userId
    })

    await Chat.findByIdAndDelete(chatId)

    res.json({
      success: true
    })
  } catch (error) {
    console.log(error)

    res.status(500).json({
      error: '删除聊天失败'
    })
  }
})

app.listen(3000, () => {
  console.log('Server is running on http://localhost:3000')
})