import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { AnimatedRupee } from '../components/AnimatedNumber';
import { formatInrFromPaise } from '../utils/format';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  fastStaggerContainerVariants,
  SPRING_SNAPPY,
  staggerContainerVariants,
  subtleScaleUpVariants,
} from '../utils/motionPresets';

interface Contribution {
  id: string;
  amountPaise: number;
  note: string;
  contributedAt: string;
}

interface SavingsGoal {
  id: string;
  name: string;
  category: string;
  targetPaise: number;
  savedPaise: number;
  remainingPaise: number;
  progressPct: number;
  targetDate: string;
  monthsLeft: number;
  suggestedMonthlyPaise: number;
  warning: string | null;
  contributions: Contribution[];
}

const QUICK_ADD_AMOUNTS = [500, 1000, 2000] as const;

export default function SavingsGoalsPage() {
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Laptop Purchase');
  const [targetInr, setTargetInr] = useState('');
  const [targetDate, setTargetDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 10);
    return d.toISOString().slice(0, 10);
  });
  const [initialContributionInr, setInitialContributionInr] = useState('');

  const [contribGoalId, setContribGoalId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ goals: SavingsGoal[] }>('/api/finance/goals');
      setGoals(data.goals);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const tNum = Number(targetInr);
    if (!Number.isFinite(tNum) || tNum <= 0) {
      setError('Enter a valid target amount.');
      return;
    }
    try {
      await apiRequest('/api/finance/goals', {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          targetInr: tNum,
          targetDate,
          initialContributionInr: Number(initialContributionInr) || 0,
        }),
      });
      setName('');
      setTargetInr('');
      setInitialContributionInr('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create goal.');
    }
  };

  const handleAddContribution = async (goalId: string) => {
    setError(null);
    const num = Number(contribAmount);
    if (!Number.isFinite(num) || num === 0) {
      setError('Enter a non-zero contribution (positive) or adjustment (negative).');
      return;
    }
    try {
      await apiRequest(`/api/finance/goals/${goalId}/contributions`, {
        method: 'POST',
        body: JSON.stringify({
          amountInr: num,
          note: contribNote,
        }),
      });
      setContribGoalId(null);
      setContribAmount('');
      setContribNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record contribution.');
    }
  };

  const handleDeleteGoal = async (id: string) => {
    await apiRequest(`/api/finance/goals/${id}`, { method: 'DELETE' });
    await load();
  };

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div variants={fadeInUpVariants}>
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
          Savings Goals
        </h2>
        <p className="text-xs sm:text-sm text-[#4E665D]">
          Every rupee saved is backed by a recorded contribution entry.
        </p>
      </motion.div>

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl"
        >
          {error}
        </motion.div>
      )}

      {/* Create Goal Form */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handleCreateGoal}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 sm:gap-4 items-end"
      >
        <div className="lg:col-span-2">
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Goal Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., ₹60,000 Coding Laptop"
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          >
            {[
              'Laptop Purchase',
              'Smartphone Purchase',
              'Emergency Fund',
              'College Fees',
              'Travel',
              'Personal Purchase',
            ].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Target (₹)</label>
          <input
            type="number"
            inputMode="numeric"
            required
            min="100"
            value={targetInr}
            onChange={(e) => setTargetInr(e.target.value)}
            placeholder="60000"
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Target Date</label>
          <input
            type="date"
            required
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
            Starting Deposit (₹)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={initialContributionInr}
            onChange={(e) => setInitialContributionInr(e.target.value)}
            placeholder="0"
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          />
        </div>

        <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
          <motion.button
            whileTap={{ scale: 0.96 }}
            whileHover={{ y: -1 }}
            transition={SPRING_SNAPPY}
            type="submit"
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-2xl cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create Savings Goal
          </motion.button>
        </div>
      </motion.form>

      {/* Goals Grid */}
      {loading ? (
        <div className="p-8 text-center text-sm text-[#4E665D]">Loading goals...</div>
      ) : goals.length === 0 ? (
        <motion.div
          variants={fadeInUpVariants}
          className="bg-white border border-[#DCE5DF] rounded-3xl p-8 sm:p-10 text-center"
        >
          <p className="text-sm font-bold text-[#0D211B] mb-1">No savings goals yet</p>
          <p className="text-xs text-[#4E665D]">
            Create an Emergency Fund or Laptop goal above to see your realistic monthly saving
            requirement.
          </p>
        </motion.div>
      ) : (
        <motion.div
          variants={fastStaggerContainerVariants}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6"
        >
          <AnimatePresence>
            {goals.map((g) => (
              <motion.div
                key={g.id}
                layout
                variants={subtleScaleUpVariants}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[#4E665D]">
                      {g.category} · Target {g.targetDate} ({g.monthsLeft} mo left)
                    </p>
                    <h3 className="font-display text-lg font-extrabold text-[#0D211B] mt-0.5 truncate">
                      {g.name}
                    </h3>
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.88 }}
                    onClick={() => handleDeleteGoal(g.id)}
                    aria-label={`Delete ${g.name}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4E665D] hover:text-red-600 hover:bg-red-50 rounded-xl cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </motion.button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-2xl font-bold text-[#008A50]">
                      <AnimatedRupee value={g.savedPaise} fromPaise />
                    </span>
                    <span className="text-xs text-[#4E665D]">
                      of {formatInrFromPaise(g.targetPaise)} ({g.progressPct}%)
                    </span>
                  </div>
                  <div className="h-3 bg-[#E9F0EC] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.min(1, g.progressPct / 100) }}
                      transition={{ duration: 0.7, ease: EASE_PREMIUM }}
                      style={{ transformOrigin: '0% 50%' }}
                      className="h-full w-full bg-[#00C875] rounded-full"
                    />
                  </div>
                  <p className="text-xs text-[#4E665D]">
                    Suggested pace:{' '}
                    <strong className="font-mono tabular-nums text-[#0D211B]">
                      {formatInrFromPaise(g.suggestedMonthlyPaise)} / month
                    </strong>{' '}
                    · Left:{' '}
                    <span className="font-mono">{formatInrFromPaise(g.remainingPaise)}</span>
                  </p>
                </div>

                {g.warning && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                    <span>{g.warning}</span>
                  </div>
                )}

                <AnimatePresence mode="wait">
                  {contribGoalId === g.id ? (
                    <motion.div
                      key="contrib-form"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                      className="p-4 bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl space-y-3"
                    >
                      <div className="flex flex-wrap gap-2">
                        {QUICK_ADD_AMOUNTS.map((amt) => (
                          <motion.button
                            key={amt}
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => setContribAmount(String(amt))}
                            className="min-h-[36px] px-3 py-1 text-xs font-mono font-bold bg-white border border-[#CFDCD4] hover:border-[#0D211B] text-[#0D211B] rounded-xl cursor-pointer"
                          >
                            +₹{amt}
                          </motion.button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={contribAmount}
                          onChange={(e) => setContribAmount(e.target.value)}
                          placeholder="Amount ₹ (negative to adjust)"
                          className="min-h-[44px] px-3 py-2 text-base sm:text-xs font-mono bg-white border border-[#CFDCD4] rounded-xl"
                        />
                        <input
                          type="text"
                          value={contribNote}
                          onChange={(e) => setContribNote(e.target.value)}
                          placeholder="Note (e.g., Internship bonus)"
                          className="min-h-[44px] px-3 py-2 text-base sm:text-xs bg-white border border-[#CFDCD4] rounded-xl"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setContribGoalId(null)}
                          className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-[#4E665D] hover:text-[#0D211B] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          type="button"
                          onClick={() => handleAddContribution(g.id)}
                          className="min-h-[40px] px-4 py-1.5 text-xs font-bold text-[#C8F94E] bg-[#0D211B] rounded-xl cursor-pointer"
                        >
                          Record Entry
                        </motion.button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.button
                      key="contrib-btn"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        setContribGoalId(g.id);
                        setContribAmount('');
                        setContribNote('');
                      }}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-bold text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EE3A] rounded-2xl transition-colors cursor-pointer"
                    >
                      + Record Contribution / Adjustment
                    </motion.button>
                  )}
                </AnimatePresence>

                <div className="pt-3 border-t border-[#EEF3F0]">
                  <p className="text-xs font-bold text-[#0D211B] mb-2">
                    Contribution Ledger ({g.contributions.length})
                  </p>
                  {g.contributions.length === 0 ? (
                    <p className="text-xs text-[#4E665D]">No contributions logged yet.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {g.contributions.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-[#F4F7F5] last:border-0"
                        >
                          <span className="text-[#4E665D] truncate pr-3">
                            {c.note || 'Contribution'} · {c.contributedAt.slice(0, 10)}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-bold shrink-0 ${
                              c.amountPaise >= 0 ? 'text-[#008A50]' : 'text-red-700'
                            }`}
                          >
                            {formatInrFromPaise(c.amountPaise, true)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </motion.div>
  );
}
