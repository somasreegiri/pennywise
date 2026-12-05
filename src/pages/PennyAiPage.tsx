import React, { useEffect, useRef, useState } from 'react';
import { Building2, History, MessageSquarePlus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../services/api';
import PennyBot from '../components/PennyBot';
import AiReplyCard from '../components/AiReplyCard';
import type { AiChatMessage, AiConversation, BankingProduct } from '../types';
import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
  fadeInUpVariants,
  fastStaggerContainerVariants,
} from '../utils/motionPresets';

interface PennyAiPageProps {
  attachedProducts: BankingProduct[];
  initialPrompt?: string;
  onClearAttachedProducts: () => void;
  onConsumeInitialPrompt: () => void;
}

const STARTER_PROMPTS = [
  { emoji: '💸', label: 'Where is my money going?', prompt: 'Where am I spending most of my money this month?' },
  { emoji: '🎯', label: 'Am I over budget?', prompt: 'Am I exceeding any of my budgets and how much can I spend safely?' },
  { emoji: '🐷', label: 'Help me save ₹1,000 more', prompt: 'How can I save ₹1,000 more every month based on my recorded expenses?' },
  { emoji: '🏦', label: 'Compare SBI vs HDFC', prompt: 'Compare SBI and HDFC savings accounts for a hostel student.' },
];

function sanitizeAiErrorMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"error"')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string; code?: number } };
      if (parsed.error?.code === 503 || parsed.error?.message?.toLowerCase().includes('high demand')) {
        return 'Penny AI is experiencing a brief traffic spike right now. Please tap Retry in a moment.';
      }
      if (parsed.error?.message) {
        return parsed.error.message;
      }
    } catch {
      // fall through
    }
  }
  return trimmed || 'Penny AI had trouble responding. Please tap Retry.';
}

export default function PennyAiPage({
  attachedProducts,
  initialPrompt,
  onClearAttachedProducts,
  onConsumeInitialPrompt,
}: PennyAiPageProps) {
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    try {
      const data = await apiRequest<{ conversations: AiConversation[] }>('/api/ai/conversations');
      setConversations(data.conversations);
    } catch {
      // ignore
    }
  };

  const loadMessages = async (convId: string) => {
    try {
      const data = await apiRequest<{ messages: AiChatMessage[] }>(
        `/api/ai/conversations/${convId}/messages`
      );
      setMessages(data.messages);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (initialPrompt) {
      setActiveConvId(null);
      setMessages([]);
      setInput(initialPrompt);
      onConsumeInitialPrompt();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, sending, error]);

  const handleSelectConversation = async (id: string) => {
    setActiveConvId(id);
    setError(null);
    setLastFailedPrompt(null);
    await loadMessages(id);
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
    setLastFailedPrompt(null);
  };

  const handleDeleteConversation = async (id: string) => {
    await apiRequest(`/api/ai/conversations/${id}`, { method: 'DELETE' });
    if (activeConvId === id) {
      handleNewChat();
    }
    await loadConversations();
  };

  const handleClearAllHistory = async () => {
    await apiRequest('/api/ai/conversations', { method: 'DELETE' });
    handleNewChat();
    setConversations([]);
  };

  const handleSend = async (promptOverride?: string, isRetry = false) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;

    setSending(true);
    setError(null);
    setLastFailedPrompt(null);
    if (!isRetry) {
      setInput('');
    }

    const tempId = `temp-${Date.now()}`;
    if (!isRetry) {
      const optimisticUser: AiChatMessage = {
        id: tempId,
        role: 'user',
        content: text,
        structured: null,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
    }

    try {
      const res = await apiRequest<{
        conversationId: string;
        assistantMessage: AiChatMessage;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          ...(activeConvId ? { conversationId: activeConvId } : {}),
          message: text,
          contextProductIds: attachedProducts.map((p) => p.id),
        }),
      });

      setActiveConvId(res.conversationId);
      setMessages((prev) => [...prev, res.assistantMessage]);
      await loadConversations();
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Penny AI failed to respond.';
      setError(sanitizeAiErrorMessage(rawMsg));
      setLastFailedPrompt(text);
    } finally {
      setSending(false);
    }
  };

  const robotMood = sending ? 'thinking' : error ? 'worried' : messages.length === 0 ? 'wave' : 'happy';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="max-w-3xl mx-auto"
    >
      <div className="bg-white border border-[#DCE5DF] rounded-3xl flex flex-col overflow-hidden h-[calc(100dvh-14rem)] min-h-[440px] lg:h-[calc(100vh-9rem)] shadow-xs">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#DCE5DF] flex items-center gap-3 shrink-0">
          <div className="w-12 h-12 rounded-2xl bg-[#F4F7F5] border border-[#DCE5DF] flex items-center justify-center overflow-hidden shrink-0">
            <PennyBot size={40} mood={robotMood} still />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-extrabold text-[#0D211B] leading-tight">Penny AI</h2>
            <p className="text-xs text-[#4E665D] truncate">Answers from your own ledger &amp; verified bank data</p>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 text-xs font-bold text-[#0D211B] bg-[#E9F0EC] hover:bg-[#DCE8E1] rounded-xl cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Chats</span>
            {conversations.length > 0 && <span className="font-mono">({conversations.length})</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              handleNewChat();
              setShowHistory(false);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 text-xs font-bold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>

        {/* History drawer (one simple list for every screen size) */}
        <AnimatePresence initial={false}>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING_SNAPPY}
              className="border-b border-[#DCE5DF] bg-[#F4F7F5] overflow-hidden shrink-0"
            >
              <div className="max-h-56 overflow-y-auto divide-y divide-[#E3EBE6]">
                {conversations.length === 0 ? (
                  <p className="p-4 text-xs text-[#4E665D]">Your private conversations will show up here.</p>
                ) : (
                  conversations.map((c) => (
                    <div
                      key={c.id}
                      className={`px-3 flex items-center justify-between gap-2 text-xs ${
                        activeConvId === c.id ? 'bg-[#EEF9F3]' : 'hover:bg-white'
                      }`}
                    >
                      <button
                        onClick={() => {
                          handleSelectConversation(c.id);
                          setShowHistory(false);
                        }}
                        className="flex-1 min-h-[44px] text-left truncate font-semibold cursor-pointer"
                      >
                        {c.title}
                      </button>
                      <button
                        onClick={() => handleDeleteConversation(c.id)}
                        aria-label="Delete conversation"
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4E665D] hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
              {conversations.length > 0 && (
                <button
                  onClick={handleClearAllHistory}
                  className="w-full min-h-[40px] text-xs font-semibold text-[#4E665D] hover:text-red-700 border-t border-[#E3EBE6] cursor-pointer"
                >
                  Clear all history
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Attached Banking Hub context */}
        <AnimatePresence>
          {attachedProducts.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING_SNAPPY}
              className="px-4 sm:px-5 py-2.5 bg-[#EEF9F3] border-b border-[#BDE7D0] flex flex-wrap items-center justify-between gap-2 text-xs overflow-hidden shrink-0"
            >
              <div className="flex items-center gap-2 text-[#0D211B] min-w-0">
                <Building2 className="w-4 h-4 text-[#008A50] shrink-0" />
                <span className="truncate">
                  <strong>Comparing:</strong> {attachedProducts.map((p) => `${p.bank_short_code} ${p.name}`).join(' · ')}
                </span>
              </div>
              <button
                onClick={onClearAttachedProducts}
                className="min-h-[36px] inline-flex items-center gap-1 px-2 text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Remove
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messages */}
        <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#FBFCFB]">
          {messages.length === 0 ? (
            <motion.div
              variants={fastStaggerContainerVariants}
              initial="hidden"
              animate="visible"
              className="py-2 sm:py-6 max-w-xl mx-auto text-center space-y-5"
            >
              <motion.div variants={fadeInUpVariants} className="flex justify-center">
                <PennyBot size={132} mood="wave" follow />
              </motion.div>
              <motion.div variants={fadeInUpVariants}>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
                  Hi, I’m Penny! What would you like to know?
                </h3>
                <p className="text-sm text-[#4E665D] mt-1">Tap a question or type your own.</p>
              </motion.div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((q) => (
                  <motion.button
                    key={q.label}
                    variants={fadeInUpVariants}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_BOUNCY}
                    onClick={() => handleSend(q.prompt)}
                    className="min-h-[56px] flex items-center gap-3 p-3.5 text-sm font-bold text-[#0D211B] bg-white hover:bg-[#EEF9F3] border border-[#DCE5DF] hover:border-[#008A50] rounded-2xl transition-colors cursor-pointer"
                  >
                    <span className="text-xl" aria-hidden="true">{q.emoji}</span>
                    {q.label}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={SPRING_SNAPPY}
                  className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-9 h-9 rounded-xl bg-[#F4F7F5] border border-[#DCE5DF] flex items-center justify-center overflow-hidden shrink-0 mt-0.5">
                      <PennyBot size={30} mood="happy" still />
                    </div>
                  )}
                  {msg.role === 'user' ? (
                    <div className="max-w-[88%] sm:max-w-xl bg-[#0D211B] text-white px-4 py-3 rounded-2xl rounded-tr-sm text-sm leading-relaxed">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="flex-1 min-w-0 max-w-2xl bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl rounded-tl-sm p-4">
                      <AiReplyCard structured={msg.structured} fallbackText={msg.content} />
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          )}

          <AnimatePresence>
            {sending && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="flex items-center gap-2.5"
              >
                <div className="w-9 h-9 rounded-xl bg-[#F4F7F5] border border-[#DCE5DF] flex items-center justify-center overflow-hidden shrink-0">
                  <PennyBot size={30} mood="thinking" still />
                </div>
                <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#EEF9F3] border border-[#BDE7D0] text-xs font-semibold text-[#0D211B]">
                  <span className="inline-flex gap-1">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        className="w-1.5 h-1.5 rounded-full bg-[#008A50]"
                        animate={{ y: [0, -4, 0] }}
                        transition={{ duration: 0.65, repeat: Infinity, delay: dot * 0.14, ease: 'easeInOut' }}
                      />
                    ))}
                  </span>
                  Penny is thinking…
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <span className="leading-relaxed">{error}</span>
              {lastFailedPrompt && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(lastFailedPrompt, true)}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Try again
                </motion.button>
              )}
            </motion.div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 sm:p-4 border-t border-[#DCE5DF] bg-white flex items-center gap-2 sm:gap-3 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Penny about spending, savings or banks…"
            aria-label="Message Penny"
            maxLength={1500}
            className="flex-1 min-w-0 min-h-[48px] px-4 text-base sm:text-sm border border-[#CFDCD4] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/30 focus:border-[#008A50]"
          />
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            transition={SPRING_SNAPPY}
            type="submit"
            aria-label="Send"
            disabled={sending || input.trim().length < 2}
            className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 text-sm font-bold text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EE3A] disabled:opacity-50 rounded-2xl transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </motion.button>
        </form>
      </div>
    </motion.div>
  );
}
