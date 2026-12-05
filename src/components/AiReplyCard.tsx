import React, { useState } from 'react';
import { ChevronDown, Lightbulb } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { StructuredAiReply } from '../types';

interface AiReplyCardProps {
  structured: StructuredAiReply | null;
  fallbackText: string;
  compact?: boolean;
}

/**
 * Simple-first rendering of a Penny answer:
 * the answer + key numbers + next steps are always visible;
 * observations, assumptions, limitations and sources live behind one toggle.
 */
export default function AiReplyCard({ structured, fallbackText, compact = false }: AiReplyCardProps) {
  const [open, setOpen] = useState(false);
  const answer = structured?.shortAnswer || fallbackText;

  const figures = structured?.supportingFigures ?? [];
  const steps = (structured?.suggestedActions ?? []).slice(0, compact ? 2 : 3);
  const hasDetails =
    !!structured &&
    (structured.observations.length > 0 ||
      structured.assumptions.length > 0 ||
      !!structured.limitations ||
      structured.sources.length > 0);

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      <p className={`${compact ? 'text-[13px]' : 'text-sm'} font-medium text-[#0D211B] leading-relaxed`}>
        {answer}
      </p>

      {figures.length > 0 && (
        <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
          {figures.slice(0, compact ? 4 : 6).map((fig, idx) => (
            <div key={idx} className="bg-white border border-[#DCE5DF] rounded-xl px-3 py-2">
              <p className="text-[11px] text-[#4E665D] leading-tight">{fig.label}</p>
              <p className="font-mono tabular-nums text-[13px] font-bold text-[#0D211B] mt-0.5 break-words">
                {fig.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {steps.length > 0 && (
        <div className="rounded-xl bg-[#EEF9F3] border border-[#BDE7D0] px-3 py-2.5">
          <p className="text-[11px] font-bold text-[#008A50] flex items-center gap-1 mb-1">
            <Lightbulb className="w-3 h-3" /> Try this
          </p>
          <ul className="space-y-1">
            {steps.map((s, i) => (
              <li key={i} className="text-xs text-[#0D211B] leading-snug flex gap-1.5">
                <span className="text-[#008A50] shrink-0">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasDetails && (
        <div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="min-h-[32px] inline-flex items-center gap-1 text-xs font-semibold text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
          >
            {open ? 'Hide details' : 'How I got this'}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
          <AnimatePresence initial={false}>
            {open && structured && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="pt-2 space-y-2 text-[11px] text-[#4E665D] leading-relaxed">
                  {structured.observations.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-[#0D211B] text-xs">
                      {structured.observations.map((o, i) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ul>
                  )}
                  {structured.assumptions.length > 0 && (
                    <p>
                      <strong className="text-[#0D211B]">Assumptions:</strong> {structured.assumptions.join(' · ')}
                    </p>
                  )}
                  {structured.limitations && (
                    <p>
                      <strong className="text-[#0D211B]">Good to know:</strong> {structured.limitations}
                    </p>
                  )}
                  {structured.sources.length > 0 && (
                    <p>
                      <strong className="text-[#0D211B]">Sources:</strong> {structured.sources.join(' · ')}
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
