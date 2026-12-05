import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import PennyBot from './PennyBot';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  fadeInUpVariants,
  popInVariants,
  SPRING_SNAPPY,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface OnboardingWizardProps {
  onComplete: () => void;
}

const GOAL_OPTIONS = [
  'Emergency Fund',
  'Monthly Discipline',
  'Laptop / Gadget',
  'Semester Fees',
  'First Bank Account',
  'Travel Fund',
];

export default function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { user, refreshUser } = useAuth();
  const [userType, setUserType] = useState<'student' | 'recent_graduate' | 'working_professional'>(
    'student'
  );
  const [livingSituation, setLivingSituation] = useState<'hostel' | 'pg' | 'home' | 'rented_flat'>(
    'hostel'
  );
  const [monthlyIncomeRange, setMonthlyIncomeRange] = useState('5000-15000');
  const [budgetPeriod, setBudgetPeriod] = useState<'monthly' | 'semester'>('monthly');
  const [primaryGoals, setPrimaryGoals] = useState<string[]>([
    'Emergency Fund',
    'Monthly Discipline',
  ]);
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const toggleGoal = (goal: string) => {
    setPrimaryGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handleSave = async (skipped = false) => {
    setSaving(true);
    try {
      await apiRequest('/api/auth/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          ...(skipped
            ? {}
            : {
                userType,
                livingSituation,
                monthlyIncomeRange,
                budgetPeriod,
                primaryGoals,
              }),
          onboardingCompleted: true,
        }),
      });
      await refreshUser();
      onComplete();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] bg-fintech-grid flex items-center justify-center p-4 sm:p-6">
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-2xl bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-8 shadow-xs"
      >
        <motion.div
          variants={fadeInUpVariants}
          className="flex items-center gap-4 pb-5 sm:pb-6 border-b border-[#DCE5DF]"
        >
          <div className="shrink-0 w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-[#C8F94E] flex items-center justify-center">
            <PennyBot size={72} mood="wave" follow />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0D211B] tracking-tight leading-tight">
              Hi {user?.fullName?.split(' ')[0] || 'there'}, I’m Penny!
            </h1>
            <p className="text-sm text-[#4E665D] mt-1">
              Three quick questions so I can personalise things. You can change them anytime.
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.94 }}
            onClick={() => handleSave(true)}
            disabled={saving}
            className="self-start min-h-[40px] px-2 text-xs font-bold text-[#4E665D] hover:text-[#0D211B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Skip
          </motion.button>
        </motion.div>

        <div className="py-6 space-y-6">
          <motion.div variants={fadeInUpVariants}>
            <label className="block text-xs font-bold text-[#0D211B] mb-2">Current Stage</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'student', label: 'College Student' },
                { id: 'recent_graduate', label: 'Recent Graduate' },
                { id: 'working_professional', label: 'Early Professional' },
              ].map((opt) => (
                <motion.button
                  key={opt.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setUserType(opt.id as typeof userType)}
                  className={`min-h-[46px] px-4 py-2.5 text-sm font-semibold rounded-2xl border text-left transition-colors cursor-pointer ${
                    userType === opt.id
                      ? 'bg-[#0D211B] text-[#C8F94E] border-[#0D211B]'
                      : 'bg-[#F4F7F5] text-[#0D211B] border-[#DCE5DF] hover:border-[#0D211B]'
                  }`}
                >
                  {opt.label}
                </motion.button>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeInUpVariants}>
            <div>
              <label className="block text-xs font-bold text-[#0D211B] mb-2">
                Living Arrangement
              </label>
              <select
                value={livingSituation}
                onChange={(e) => setLivingSituation(e.target.value as typeof livingSituation)}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl bg-[#F4F7F5] focus:bg-white focus:outline-none focus:border-[#00A862]"
              >
                <option value="hostel">College Hostel</option>
                <option value="pg">Paying Guest (PG)</option>
                <option value="home">Living with Family</option>
                <option value="rented_flat">Shared / Rented Flat</option>
              </select>
            </div>
          </motion.div>

          <motion.div variants={fadeInUpVariants}>
            <label className="block text-xs font-bold text-[#0D211B] mb-2">
              Primary Financial Goals
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {GOAL_OPTIONS.map((goal) => {
                const active = primaryGoals.includes(goal);
                return (
                  <motion.button
                    key={goal}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    onClick={() => toggleGoal(goal)}
                    className={`min-h-[46px] px-3.5 py-2 text-xs font-bold rounded-2xl border flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C8F94E] border-[#0D211B] text-[#0D211B]'
                        : 'bg-[#F4F7F5] border-[#DCE5DF] text-[#0D211B] hover:border-[#0D211B]'
                    }`}
                  >
                    <span className="truncate">{goal}</span>
                    <AnimatePresence>
                      {active && (
                        <motion.span
                          variants={popInVariants}
                          initial="hidden"
                          animate="visible"
                          exit="hidden"
                          className="shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
          <motion.div variants={fadeInUpVariants}>
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              aria-expanded={showMore}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
            >
              More options
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMore ? 'rotate-180' : ''}`} />
            </button>
            {showMore && (
              <div className="mt-3 space-y-6">
            <div>
              <label className="block text-xs font-bold text-[#0D211B] mb-2">
                Monthly Allowance / Income Range (INR)
              </label>
              <select
                value={monthlyIncomeRange}
                onChange={(e) => setMonthlyIncomeRange(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm border border-[#CFDCD4] rounded-xl bg-[#F4F7F5] focus:bg-white focus:outline-none focus:border-[#00A862]"
              >
                <option value="under-5000">Under ₹5,000</option>
                <option value="5000-15000">₹5,000 – ₹15,000</option>
                <option value="15000-30000">₹15,000 – ₹30,000</option>
                <option value="30000-plus">Above ₹30,000</option>
              </select>
            </div>

          <div>
            <label className="block text-xs font-bold text-[#0D211B] mb-2">
              Preferred Budgeting Cadence
            </label>
            <div className="grid grid-cols-2 sm:inline-flex p-1 bg-[#E9F0EC] rounded-2xl w-full sm:w-auto">
              {(['monthly', 'semester'] as const).map((period) => (
                <motion.button
                  key={period}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setBudgetPeriod(period)}
                  className={`relative z-10 min-h-[42px] px-4 py-1.5 text-xs font-bold rounded-xl capitalize transition-colors cursor-pointer ${
                    budgetPeriod === period
                      ? 'text-[#C8F94E]'
                      : 'text-[#4E665D] hover:text-[#0D211B]'
                  }`}
                >
                  {budgetPeriod === period && (
                    <motion.span
                      layoutId="onboardingCadencePill"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 bg-[#0D211B] rounded-xl -z-10"
                    />
                  )}
                  {period} Planning
                </motion.button>
              ))}
            </div>
          </div>
              </div>
            )}
          </motion.div>
        </div>

        <motion.div
          variants={fadeInUpVariants}
          className="pt-5 border-t border-[#DCE5DF] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs text-[#4E665D]">
            We never collect banking passwords, UPI PINs, or identity documents.
          </p>
          <motion.button
            whileHover={{ y: -1, scale: 1.015 }}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_SNAPPY}
            onClick={() => handleSave(false)}
            disabled={saving}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-2xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {saving ? 'Saving…' : 'Let’s go'}
            <ArrowRight className="w-4 h-4" />
          </motion.button>
        </motion.div>
      </motion.div>
    </div>
  );
}
