import { useCallback, useMemo, useRef, useState } from 'react';
import { compactHermesHistory, sendHermesMessage } from '../services/hermesAgent.js';

const TOKEN_LIMIT = 256000;
const KEEP_VERBATIM = 8;
const INITIAL_GREETING = { role: 'assistant', content: 'Chào bạn, Agent đây. Muốn đi ăn, cà phê, dạo phố hay tìm đường quanh Sài Gòn thì nhắn tôi một câu.', isInitialGreeting: true };

function estimateTokensForMessages(messages = []) {
  const chars = messages.reduce((total, message) => total + String(message.content || '').length + String(message.role || '').length + 8, 0);
  return Math.ceil(chars / 4);
}

export function useHermes(context, onToolAction, personaMode = 'chill') {
  const [messages, setMessages] = useState([INITIAL_GREETING]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesRef = useRef(messages);
  const loadingRef = useRef(false);
  const tokenEstimate = useMemo(() => estimateTokensForMessages(messages), [messages]);

  const commitMessages = useCallback((nextMessages) => {
    messagesRef.current = nextMessages;
    setMessages(nextMessages);
  }, []);

  async function compactIfNeeded(candidateMessages) {
    const estimate = estimateTokensForMessages(candidateMessages);
    if (estimate <= TOKEN_LIMIT || candidateMessages.length <= KEEP_VERBATIM) return candidateMessages;

    const oldMessages = candidateMessages.slice(0, -KEEP_VERBATIM);
    const recentMessages = candidateMessages.slice(-KEEP_VERBATIM);
    const summary = await compactHermesHistory(oldMessages);
    return [
      { role: 'system', content: `Tóm tắt phần trò chuyện cũ: ${summary}\nGiữ giọng ${personaMode === 'matday' ? 'mặt dày cà khịa thân thiện' : 'chill ấm áp'} hiện tại.` },
      ...recentMessages
    ];
  }

  async function sendMessage(text) {
    return runHermesTurn({
      text,
      getMessages: () => messagesRef.current,
      busyRef: loadingRef,
      commitMessages,
      setBusy: setIsLoading,
      compactIfNeeded,
      sendHermes: sendHermesMessage,
      context,
      callbacks: onToolAction,
      personaMode,
    });
  }

  const updateInitialGreeting = useCallback((greeting) => {
    setMessages((currentMessages) => {
      if (currentMessages.length !== 1 || !currentMessages[0].isInitialGreeting) return currentMessages;
      if (currentMessages[0].content === greeting) return currentMessages;
      const nextMessages = [{ ...currentMessages[0], content: greeting }];
      messagesRef.current = nextMessages;
      return nextMessages;
    });
  }, []);

  return { messages, sendMessage, isLoading, tokenEstimate, updateInitialGreeting };
}

export async function runHermesTurn({
  text,
  getMessages,
  busyRef,
  commitMessages,
  setBusy,
  compactIfNeeded,
  sendHermes,
  context,
  callbacks,
  personaMode = 'chill',
}) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return { sent: false, reason: 'empty' };
  if (busyRef.current) return { sent: false, reason: 'busy' };

  busyRef.current = true;
  setBusy(true);

  const userTurn = { role: 'user', content: trimmed };
  const next = [...getMessages(), userTurn];
  commitMessages(next);

  try {
    const compacted = await compactIfNeeded(next);
    if (compacted !== next) commitMessages(compacted);
    const reply = await sendHermes(trimmed, compacted.slice(0, -1), context, createHermesCallbackDispatch(callbacks), personaMode);
    const withReply = [...compacted, { role: 'assistant', content: reply }];
    const finalMessages = await compactIfNeeded(withReply);
    commitMessages(finalMessages);
    return { sent: true, ok: true, reply };
  } catch (error) {
    const fallbackReply = `Agent bị lỗi: ${error?.message || 'không rõ nguyên nhân'}. Hỏi lại sau một nhịp nhé.`;
    commitMessages([...getMessages(), { role: 'assistant', content: fallbackReply }]);
    return { sent: true, ok: false, error, reply: fallbackReply };
  } finally {
    busyRef.current = false;
    setBusy(false);
  }
}

export function createHermesCallbackDispatch(onToolAction) {
  if (typeof onToolAction === 'function') return { onToolAction };
  if (onToolAction && typeof onToolAction === 'object') return onToolAction;
  return {};
}
