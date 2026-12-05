import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Send, X } from 'lucide-react';
import PennyBot, { PennyMood } from './PennyBot';
import AiReplyCard from './AiReplyCard';
import { apiRequest } from '../services/api';
import { SPRING_BOUNCY, SPRING_SNAPPY } from '../utils/motionPresets';
import type { AiChatMessage, PennyTip, WorkspaceTab } from '../types';

interface PennyWidgetProps {
  activeTab: WorkspaceTab;
  onOpenFullChat: () => void;
}

// Remember which tips were already shown this session so the bubble never nags or covers buttons
const shownTips = new Set<string>();

const QUICK_PROMPTS = [
  'Where am I spending most?',
  'Am I over any budget?',
  'How can I save more?',
];

export default function PennyWidget({ activeTab, onOpenFullChat }: PennyWidgetProps) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState<PennyTip | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Load a contextual tip whenever the student moves to a new screen (cheap, no LLM call)
  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const data = await apiRequest<PennyTip>('/api/ai/tip');
        if (cancelled) return;
        setTip(data);
        const fresh = !shownTips.has(data.tip);
        shownTips.add(data.tip);
        setBubbleVisible(fresh && activeTab !== 'dashboard');
      } catch {
        // stay quiet — the robot is still there
      }
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [activeTab]);

  // Bubble fades away on its own
  useEffect(() => {
    if (!bubbleVisible) return;
    const t = window.setTimeout(() => setBubbleVisible(false), 6000);
    return () => window.clearTimeout(t);
  }, [bubbleVisible, tip]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending, error]);

  // Close panel on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async (text: string) => {
    const message = text.trim();
    if (message.length < 2 || sending) return;
    setError(null);
    setInput('');
    setSending(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: message, structured: null, createdAt: new Date().toISOString() },
    ]);
    try {
      const res = await apiRequest<{ conversationId: string; assistantMessage: AiChatMessage }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ ...(conversationId ? { conversationId } : {}), message }),
      });
      setConversationId(res.conversationId);
      setMessages((prev) => [...prev, res.assistantMessage]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Penny could not answer right now.');
    } finally {
      setSending(false);
    }
  };

  // The full chat page already has Penny front and centre
  if (activeTab === 'penny-ai') return null;

  const mood: PennyMood = sending ? 'thinking' : open ? 'happy' : tip?.mood === 'celebrate' ? 'celebrate' : tip?.mood ?? 'wave';

  return (
    <>
      {/* Mobile scrim */}
      <AnimatePresence>
        {open && (
          <motion.button
            key="scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            aria-label="Close Penny chat"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-[#0D211B]/30 sm:hidden"
          />
        )}
      </AnimatePresence>

      <div className="fixed z-40 right-3 sm:right-6 bottom-[5.25rem] lg:bottom-6 flex flex-col items-end gap-2 no-print">
        {/* Chat panel */}
        <AnimatePresence>
          {open && (
            <motion.section
              key="panel"
              role="dialog"
              aria-label="Chat with Penny"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={SPRING_SNAPPY}
              className="fixed inset-x-3 bottom-[5.25rem] sm:static sm:w-[380px] h-[min(540px,calc(100dvh-8rem))] bg-white border border-[#DCE5DF] rounded-3xl shadow-2xl shadow-[#0D211B]/15 flex flex-col overflow-hidden"
            >
              <header className="flex items-center gap-3 px-4 py-3 bg-[#0D211B] text-white shrink-0">
                <div className="w-11 h-11 rounded-2xl bg-[#F4F7F5] flex items-center justify-center overflow-hidden shrink-0">
                  <PennyBot size={34} mood={sending ? 'thinking' : 'happy'} still />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold leading-tight">Penny</p>
                  <p className="text-[11px] text-[#9BB5AA] truncate">Your money buddy · answers from your own data</p>
                </div>
                <button
                  onClick={() => {
                    setOpen(false);
                    onOpenFullChat();
                  }}
                  className="min-h-[36px] px-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#C8F94E] hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  Full chat <ArrowUpRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#C5D6CF] hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4F7F5]">
                {messages.length === 0 && (
                  <div className="space-y-3">
                    <div className="bg-white border border-[#DCE5DF] rounded-2xl rounded-tl-sm px-3.5 py-3 text-[13px] text-[#0D211B] leading-relaxed">
                      {tip?.tip || 'Hi! I’m Penny. Ask me anything about your money.'}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[...(tip?.prompt ? [tip.prompt] : []), ...QUICK_PROMPTS.filter((q) => !(tip?.prompt && /budget/i.test(tip.prompt) && /budget/i.test(q)))].slice(0, 4).map((q) => (
                        <button
                          key={q}
                          onClick={() => send(q)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#0D211B] bg-white hover:bg-[#EEF9F3] border border-[#DCE5DF] hover:border-[#008A50] rounded-full transition-colors cursor-pointer text-left"
                        >
                          {q.length > 48 ? q.slice(0, 46) + '…' : q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) =>
                  m.role === 'user' ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] bg-[#0D211B] text-white px-3.5 py-2.5 rounded-2xl rounded-tr-sm text-[13px] leading-relaxed">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="bg-white border border-[#DCE5DF] rounded-2xl rounded-tl-sm p-3.5">
                      <AiReplyCard structured={m.structured} fallbackText={m.content} compact />
                    </div>
                  )
                )}

                {sending && (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white border border-[#DCE5DF] text-xs text-[#4E665D]">
                    <span className="inline-flex gap-1">
                      {[0, 1, 2].map((d) => (
                        <motion.span
                          key={d}
                          className="w-1.5 h-1.5 rounded-full bg-[#008A50]"
                          animate={{ y: [0, -4, 0] }}
                          transition={{ duration: 0.6, repeat: Infinity, delay: d * 0.13 }}
                        />
                      ))}
                    </span>
                    Penny is thinking…
                  </div>
                )}

                {error && (
                  <p role="alert" className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    {error}
                  </p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
                className="p-3 border-t border-[#DCE5DF] bg-white flex items-center gap-2 shrink-0"
              >
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={1500}
                  placeholder="Ask Penny…"
                  aria-label="Message Penny"
                  className="flex-1 min-w-0 min-h-[42px] px-3.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#008A50]/30 focus:border-[#008A50]"
                />
                <button
                  type="submit"
                  disabled={sending || input.trim().length < 2}
                  aria-label="Send"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EE3A] disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Speech bubble */}
        <AnimatePresence>
          {!open && bubbleVisible && tip && (
            <motion.button
              key="bubble"
              initial={{ opacity: 0, y: 8, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.95 }}
              transition={SPRING_BOUNCY}
              onClick={() => {
                setBubbleVisible(false);
                setOpen(true);
              }}
              className="relative max-w-[240px] text-left bg-white border border-[#DCE5DF] rounded-2xl rounded-br-sm shadow-lg shadow-[#0D211B]/10 px-3.5 py-2.5 text-xs font-medium text-[#0D211B] leading-snug cursor-pointer"
            >
              {tip.tip}
            </motion.button>
          )}
        </AnimatePresence>

        {/* Robot button */}
        {!open && (
          <motion.button
            type="button"
            onClick={() => {
              setBubbleVisible(false);
              setOpen(true);
            }}
            aria-label="Chat with Penny, your money assistant"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_BOUNCY}
            className="relative w-[68px] h-[68px] rounded-full bg-white border-2 border-[#0D211B] shadow-lg shadow-[#0D211B]/20 flex items-center justify-center cursor-pointer"
          >
            <PennyBot size={50} mood={mood} follow />
            {tip && bubbleVisible === false && tip.mood === 'worried' && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-400 border-2 border-white" />
            )}
          </motion.button>
        )}
      </div>
    </>
  );
}
