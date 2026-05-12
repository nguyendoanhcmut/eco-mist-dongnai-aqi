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

function getAutoGreeting(personaMode = 'chill', date = new Date()) {
  const hour = date.getHours()
  const greetings = {
    chill: {
      morning: 'Sáng sớm thoáng á, tranh thủ đi bộ không?',
      noon: 'Nắng gắt rồi, ở indoor cho lành...',
      afternoon: 'Chiều rồi, tính đi đâu không?',
      evening: 'Tối mát rồi, ra ngoài hít thở đi',
      late: 'Khuya rồi, mai tính tiếp nha',
    },
    matday: {
      morning: 'Sáng rồi đó, dậy coi xong hãy phóng xe nha',
      noon: 'Trưa nắng muốn khét, kiếm chỗ máy lạnh đi chứ lì gì nữa?',
      afternoon: 'Chiều bớt gắt rồi, muốn đi đâu thì nói lẹ tôi tính đường',
      evening: 'Tối mát hơn rồi, đi chill được nhưng né chỗ kẹt xe nha',
      late: 'Ê, giờ này chưa ngủ à bồ, tính đi đâu quậy?',
    },
  }
  const set = greetings[personaMode] || greetings.chill
  if (hour >= 6 && hour < 11) return set.morning
  if (hour >= 11 && hour < 14) return set.noon
  if (hour >= 14 && hour < 17) return set.afternoon
  if (hour >= 17 && hour < 22) return set.evening
  return set.late
}

function AgentChat({ appContext, toolCallbacks }) {
  const [input, setInput] = useState('')
  const [isScrolledUp, setIsScrolledUp] = useState(false)
  const [thinkingPhrase, setThinkingPhrase] = useState(THINKING_PHRASES[0])
  const [personaMode, setPersonaMode] = useState('chill')
  const autoGreeting = getAutoGreeting(personaMode)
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
    <aside className={`agent-chat ${personaMode === 'matday' ? 'matday-mode' : 'chill-mode'}`} aria-label="Chat tác nhân Map Mát">
      <header className="agent-chat-header">
        <div className="agent-title">
          <strong>Map Mát Agent</strong>
          <span>Đi đâu cho mát?</span>
        </div>
        <div className="persona-toggle" role="group" aria-label="Chọn giọng chat">
          <button
            className={personaMode === 'chill' ? 'active' : ''}
            type="button"
            onClick={() => setPersonaMode('chill')}
            aria-pressed={personaMode === 'chill'}
          >
            Chill
          </button>
          <button
            className={personaMode === 'matday' ? 'active' : ''}
            type="button"
            onClick={() => setPersonaMode('matday')}
            aria-pressed={personaMode === 'matday'}
          >
            M?t d?y
          </button>
        </div>
        <span className="token-pill">{formatTokenEstimate(tokenEstimate)}</span>
      </header>

      <div className="agent-chat-log" ref={scrollRef} onScroll={updateScrollState} aria-live="polite">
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

      {isScrolledUp && (
        <button className="scroll-bottom-button" type="button" onClick={() => scrollToBottom('smooth')}>
          Xuống tin mới
        </button>
      )}

      <form className="chat-form" onSubmit={submit}>
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          rows="2"
          aria-label="Nhắn cho Map Mát"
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
