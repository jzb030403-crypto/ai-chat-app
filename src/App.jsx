import { useState, useRef, useEffect } from 'react'
import './App.css'

function App() {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState([])
  const [chats, setChats] = useState([])
  const [currentChatId, setCurrentChatId] = useState(null)
  const [loading, setLoading] = useState(false)
  const [user, setUser] = useState(null)

  const chatEndRef = useRef(null)

  useEffect(() => {
    autoLogin()
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: 'smooth'
    })
  }, [messages])

  const getToken = () => {
    return localStorage.getItem('token')
  }

  const autoLogin = async () => {
    try {
      const token = getToken()

      if (!token) return

      const response = await fetch('http://localhost:3000/api/user', {
        headers: {
          Authorization: token
        }
      })

      const data = await response.json()

      if (data.error) {
        localStorage.removeItem('token')
        return
      }

      setUser(data)
      await fetchChats()
    } catch (error) {
      console.log(error)
    }
  }

  const register = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: 'handsomeboy',
          email: 'handsomeboy@test.com',
          password: '123456'
        })
      })

      const data = await response.json()
      console.log(data)
    } catch (error) {
      console.log(error)
    }
  }

  const login = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: 'handsomeboy@test.com',
          password: '123456'
        })
      })

      const data = await response.json()

      if (data.token) {
        localStorage.setItem('token', data.token)
        setUser(data.user)
        await fetchChats()
      }

      console.log(data)
    } catch (error) {
      console.log(error)
    }
  }

  const logout = () => {
    localStorage.removeItem('token')
    setUser(null)
    setChats([])
    setMessages([])
    setCurrentChatId(null)
  }

  const fetchChats = async () => {
    try {
      const token = getToken()

      const response = await fetch('http://localhost:3000/api/chats', {
        headers: {
          Authorization: token
        }
      })

      const data = await response.json()

      if (!data.error) {
        setChats(data)
      }
    } catch (error) {
      console.log(error)
    }
  }

  const loadChat = async (chatId) => {
    try {
      const token = getToken()

      setCurrentChatId(chatId)

      const response = await fetch(
        `http://localhost:3000/api/messages/${chatId}`,
        {
          headers: {
            Authorization: token
          }
        }
      )

      const data = await response.json()

      if (!data.error) {
        setMessages(
          data.map((msg) => ({
            role: msg.role,
            content: msg.content
          }))
        )
      }
    } catch (error) {
      console.log(error)
    }
  }

  const newChat = () => {
    setCurrentChatId(null)
    setMessages([])
    setInput('')
  }

  const sendMessage = async () => {
    if (input.trim() === '') return
    if (loading) return
    if (!user) return

    const token = getToken()

    const userMessage = {
      role: 'user',
      content: input
    }

    const currentInput = input

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const response = await fetch('http://localhost:3000/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: token
        },
        body: JSON.stringify({
          message: currentInput,
          chatId: currentChatId
        })
      })

      const data = await response.json()

      if (!currentChatId && data.chatId) {
        setCurrentChatId(data.chatId)
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.reply
        }
      ])

      await fetchChats()

      setLoading(false)
    } catch (error) {
      console.log(error)

      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: '出错了，请检查网络或API。'
        }
      ])

      setLoading(false)
    }
  }

  const deleteChat = async (chatId) => {
    try {
      const token = getToken()

      await fetch(`http://localhost:3000/api/chats/${chatId}`, {
        method: 'DELETE',
        headers: {
          Authorization: token
        }
      })

      if (currentChatId === chatId) {
        setCurrentChatId(null)
        setMessages([])
      }

      await fetchChats()
    } catch (error) {
      console.log(error)
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <button onClick={newChat}>+ 新对话</button>

        {!user && (
          <div>
            <button onClick={register}>注册测试账号</button>
            <button onClick={login}>登录测试账号</button>
          </div>
        )}

        {user && (
          <div>
            <p>当前用户：{user.username}</p>
            <button onClick={logout}>退出登录</button>
          </div>
        )}

        <h3>聊天历史</h3>

        <div className="history-list">
          {chats.map((chat) => (
            <div
              key={chat._id}
              className={
                currentChatId === chat._id
                  ? 'history-item active-history'
                  : 'history-item'
              }
              onClick={() => loadChat(chat._id)}
            >
              <span>{chat.title}</span>

              <button
                className="delete-chat-button"
                onClick={(e) => {
                  e.stopPropagation()
                  deleteChat(chat._id)
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>

      <div className="chat-container">
        <header className="chat-header">
          <h1>我的人工智能聊天应用程序</h1>
          <p>Full Stack AI Chat App</p>
        </header>

        <main className="chat-main">
          {!user && (
            <div className="message bot-message">
              <div className="message-content">
                <div className="avatar">🤖</div>
                <div className="message-text">
                  请先注册或登录，然后开始聊天。
                </div>
              </div>
            </div>
          )}

          {messages.map((msg, index) => (
            <div
              key={index}
              className={
                msg.role === 'user'
                  ? 'message user-message'
                  : 'message bot-message'
              }
            >
              <div className="message-content">
                {msg.role === 'assistant' && (
                  <div className="avatar">🤖</div>
                )}

                <div className="message-text">{msg.content}</div>

                {msg.role === 'user' && (
                  <div className="avatar user-avatar">👤</div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="message bot-message">
              <div className="message-content">
                <div className="avatar">🤖</div>
                <div className="message-text">AI 正在思考...</div>
              </div>
            </div>
          )}

          <div ref={chatEndRef}></div>
        </main>

        <section className="chat-input-area">
          <textarea
            placeholder={
              user ? '请输入消息...' : '请先登录后再聊天'
            }
            value={input}
            disabled={!user}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                sendMessage()
              }
            }}
          />

          <button onClick={sendMessage} disabled={loading || !user}>
            {loading ? '思考中...' : '发送'}
          </button>
        </section>
      </div>
    </div>
  )
}

export default App