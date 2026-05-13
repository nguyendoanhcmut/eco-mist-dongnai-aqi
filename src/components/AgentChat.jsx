import { useEffect, useRef, useState } from 'react'
import { useHermes } from '../hooks/useHermes.js'
import './AgentChat.css'

function renderMarkdown(text) {
  if (!text) return null

  return String(text).split('\n').map((line, index) => {
    const trimmed = line.trim()
    if (!trimmed) return <br key={index} />

    const listMatch = trimmed.match(/^[-*]\s+(.+)/)
    const content = listMatch ? listMatch[1] : trimmed
    const parts = content.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={partIndex}>{part.slice(2, -2)}</strong>
      }
      return part
    })

    if (listMatch) {
      return <li className="chat-li" key={index}>{parts}</li>
    }

    return <p className="chat-p" key={index}>{parts}</p>
  })
}

function formatTokenEstimate(tokens) {
  if (tokens >= 1000) return `~${Math.round(tokens / 1000)}k token`
  return `~${tokens} token`
}

const THINKING_PHRASES = [
  'Đang nghĩ...',
  'Đợi xíu nha...',
  'Để coi...',
  'Check nhẹ...',
  'Tính đường nè...',
  'Lật bản đồ coi...',
  'Hỏi ông Google...',
  'Đang tính toán...',
]

function getAutoGreeting(date = new Date()) {
  const hour = date.getHours()
  const greetings = {
    morning: 'Sáng sớm thoáng á, bạn muốn đi bộ hay kiếm đồ ăn nhẹ không?',
    noon: 'Nắng gắt rồi, mình ưu tiên chỗ mát hoặc trong nhà cho dễ chịu nha.',
    afternoon: 'Chiều rồi, bạn muốn đi đâu mình gợi ý cho gọn.',
    evening: 'Tối mát hơn rồi, mình tìm chỗ ăn/chill đỡ ngột cho bạn nhé.',
    late: 'Khuya rồi, nếu vẫn cần ra ngoài mình sẽ chọn tuyến gọn và dễ chịu.',
  }
  if (hour >= 6 && hour < 11) return greetings.morning
  if (hour >= 11 && hour < 14) return greetings.noon
  if (hour >= 14 && hour < 17) return greetings.afternoon
  if (hour >= 17 && hour < 22) return greetings.evening
  return greetings.late
}

function AgentChat({ appContext, toolCallbacks }) {
  const [input, setInput] = useState('')
  const [isScrolledUp, setIsScrolledUp] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches
  ))
  const [thinkingPhrase, setThinkingPhrase] = useState(THINKING_PHRASES[0])
  const personaMode = 'chill'
  const autoGreeting = getAutoGreeting()
  const chatState = isCollapsed ? 'collapsed' : 'expanded'
  const wasLoadingRef = useRef(false)
  const scrollRef = useRef(null)
  const bottomRef = useRef(null)
  const { messages, sendMessage, isLoading, tokenEstimate, updateInitialGreeting } = useHermes(appContext, toolCallbacks, personaMode)

  function userIsNearBottom() {
    const node = scrollRef.current
    if (!node) return true
    return node.scrollHeight - node.scrollTop - node.clientHeight < 72
  }

  function updateScrollState() {
    setIsScrolledUp(!userIsNearBottom())
  }

  function scrollToBottom(behavior = 'smooth') {
    bottomRef.current?.scrollIntoView({ behavior, block: 'end' })
  }

  useEffect(() => {
    updateInitialGreeting(autoGreeting)
  }, [autoGreeting, updateInitialGreeting])

  useEffect(() => {
    if (!isScrolledUp || userIsNearBottom()) scrollToBottom('smooth')
  }, [messages, isLoading, isScrolledUp])

  useEffect(() => {
    if (isLoading && !wasLoadingRef.current) {
      const index = Math.floor(Math.random() * THINKING_PHRASES.length)
      setThinkingPhrase(THINKING_PHRASES[index])
    }
    wasLoadingRef.current = isLoading
  }, [isLoading])

  async function submit(event) {
    event.preventDefault()
    const text = input.trim()
    if (!text || isLoading) return
    setInput('')
    await sendMessage(text)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit(event)
    }
  }

  return (
    <aside
      className={`agent-chat chill-mode${isCollapsed ? ' collapsed' : ''}`}
      aria-label="Agent"
      data-chat-state={chatState}
      data-pending={isLoading ? 'true' : 'false'}
    >
      <header className="agent-chat-header">
        <div className="agent-title">
          <strong>Agent</strong>
        </div>
        <span className="token-pill">{formatTokenEstimate(tokenEstimate)}</span>
        <button
          className="agent-collapse-toggle"
          type="button"
          aria-label={isCollapsed ? 'Mở Agent' : 'Thu gọn Agent'}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'Mở Agent' : 'Thu gọn Agent'}
          onClick={() => setIsCollapsed((current) => !current)}
        >
          {isCollapsed ? 'Mở chat' : 'Thu gọn'}
        </button>
      </header>

      <div className="agent-chat-log" ref={scrollRef} onScroll={updateScrollState} aria-live="polite" aria-hidden={isCollapsed}>
        {messages.length === 0 && !isLoading && (
          <div className="chat-greeting">{autoGreeting}</div>
        )}
        {messages.map((message, index) => (
          <div className={`chat-bubble ${message.role === 'user' ? 'user' : 'agent'}`} key={`${message.role}-${index}`}>
            {message.role === 'user' ? message.content : renderMarkdown(message.content)}
          </div>
        ))}
        {isLoading && (
          <div className="chat-bubble agent">
            <span className="typing-dots">{thinkingPhrase}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {isScrolledUp && !isCollapsed && (
        <button className="scroll-bottom-button" type="button" onClick={() => scrollToBottom('smooth')}>
          Xuống tin mới
        </button>
      )}

      <form className="chat-form" onSubmit={submit} aria-hidden={isCollapsed}>
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          rows="2"
          aria-label="Nhắn cho Agent"
          placeholder="Hôm nay đi đâu cho đỡ bị nướng?"
        />
        <button className="send-btn" disabled={isLoading} type="submit">
          {isLoading ? 'Đợi xíu' : 'Gửi'}
        </button>
      </form>
    </aside>
  )
}

export default AgentChat
