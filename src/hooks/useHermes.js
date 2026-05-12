import { useCallback, useMemo, useState } from 'react';
import { compactHermesHistory, sendHermesMessage } from '../services/hermesAgent.js';

const TOKEN_LIMIT = 256000;
const KEEP_VERBATIM = 8;

function estimateTokensForMessages(messages = []) {
  const chars = messages.reduce((total, message) => total + String(message.content || '').length + String(message.role || '').length + 8, 0);
  return Math.ceil(chars / 4);
}

export function useHermes(context, onToolAction, personaMode = 'chill') {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Chào bạn, Map Mát đây. Muốn đi ăn, cà phê, dạo phố hay tìm đường quanh Sài Gòn thì nhắn tôi một câu.', isInitialGreeting: true }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const tokenEstimate = useMemo(() => estimateTokensForMessages(messages), [messages]);

  async function compactIfNeeded(candidateMessages) {
    const estimate = estimateTokensForMessages(candidateMessages);
    if (estimate <= TOKEN_LIMIT || candidateMessages.length <= KEEP_VERBATIM) return candidateMessages;

    const oldMessages = candidateMessages.slice(0, -KEEP_VERBATIM);
    const recentMessages = candidateMessages.slice(-KEEP_VERBATIM);
    const summary = await compactHermesHistory(oldMessages);
    return [
      { role: 'system', content: `Tóm tắt phần trò chuyện cũ: ${summary}\nGiữ giọng ${personaMode === 'matday' ? 'mặt dày cà khịa thân thiện' : 'chill ấm áp'} của Map Mát.` },
      ...recentMessages
    ];
  }

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    const next = [...messages, { role: 'user', content: trimmed }];
    setMessages(next);
    setIsLoading(true);

    try {
      const compacted = await compactIfNeeded(next);
      if (compacted !== next) setMessages(compacted);
      const reply = await sendHermesMessage(trimmed, compacted.slice(0, -1), context, createHermesCallbackDispatch(onToolAction), personaMode);
      const withReply = [...compacted, { role: 'assistant', content: reply }];
      setMessages(await compactIfNeeded(withReply));
    } finally {
      setIsLoading(false);
    }
  }

  const updateInitialGreeting = useCallback((greeting) => {
    setMessages((currentMessages) => {
      if (currentMessages.length !== 1 || !currentMessages[0].isInitialGreeting) return currentMessages;
      if (currentMessages[0].content === greeting) return currentMessages;
      return [{ ...currentMessages[0], content: greeting }];
    });
  }, []);

  return { messages, sendMessage, isLoading, tokenEstimate, updateInitialGreeting };
}

export function createHermesCallbackDispatch(onToolAction) {
  if (typeof onToolAction === 'function') return { onToolAction };
  if (onToolAction && typeof onToolAction === 'object') return onToolAction;
  return {};
}
