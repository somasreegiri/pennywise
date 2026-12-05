import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import PennyBot from './PennyBot';
import { apiRequest } from '../services/api';
import { SPRING_SNAPPY } from '../utils/motionPresets';
import type { PennyTip, WorkspaceTab } from '../types';

/** The friendly "Penny says…" card on the Home screen. Pulls a real tip from the server. */
export default function PennyTipCard({ onNavigate }: { onNavigate: (tab: WorkspaceTab) => void }) {
  const [tip, setTip] = useState<PennyTip | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest<PennyTip>('/api/ai/tip')
      .then((t) => !cancelled && setTip(t))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const mood = tip?.mood ?? 'wave';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SNAPPY}
      className="relative overflow-hidden rounded-3xl bg-[#C8F94E] border border-[#0D211B]/10 p-4 sm:p-5 flex items-center gap-4"
    >
      <div className="shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white/70 flex items-center justify-center">
        <PennyBot size={76} mood={mood} follow />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-[#0D211B]/70 mb-0.5">Penny says</p>
        <p className="font-display text-base sm:text-lg font-bold text-[#0D211B] leading-snug">
          {tip?.tip ?? 'Hi! Let me take a look at your money…'}
        </p>
        <button
          onClick={() => onNavigate('penny-ai')}
          className="mt-2.5 min-h-[40px] inline-flex items-center gap-1.5 px-4 text-xs font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer"
        >
          Ask Penny <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.section>
  );
}
