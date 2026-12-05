import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { AnimatedRupee } from '../components/AnimatedNumber';
import {
  EXPENSE_CATEGORIES,
  formatInrFromPaise,
  formatMonthLabel,
  getCurrentMonth,
} from '../utils/format';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  fastStaggerContainerVariants,
  SPRING_SNAPPY,
  staggerContainerVariants,
  subtleScaleUpVariants,
} from '../utils/motionPresets';

interface BudgetRow {
  id: string;
  month: string;
  category: string;
  limitPaise: number;
  actualPaise: number;
  previousActualPaise: number;
  remainingPaise: number;
  utilizationPct: number;
  alertThresholdPct: number;
  status: 'healthy' | 'warning' | 'exceeded';
}

export default function BudgetPlannerPage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [totalSpentPaise, setTotalSpentPaise] = useState(0);
  const [prevTotalSpentPaise, setPrevTotalSpentPaise] = useState(0);
  const [prevMonth, setPrevMonth] = useState('');
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState('Overall');
  const [limitInr, setLimitInr] = useState('');
  const [alertThresholdPct, setAlertThresholdPct] = useState(80);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (m: string) => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        month: string;
        previousMonth: string;
        totalSpentPaise: number;
        totalPreviousMonthSpentPaise: number;
        budgets: BudgetRow[];
      }>(`/api/finance/budgets?month=${encodeURIComponent(m)}`);
      setBudgets(data.budgets);
      setTotalSpentPaise(data.totalSpentPaise);
      setPrevTotalSpentPaise(data.totalPreviousMonthSpentPaise);
      setPrevMonth(data.previousMonth);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
  }, [month]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(limitInr);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a positive INR budget limit.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/finance/budgets', {
        method: 'POST',
        body: JSON.stringify({
          month,
          category,
          limitInr: num,
          alertThresholdPct,
        }),
      });
      setLimitInr('');
      await load(month);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/finance/budgets/${id}`, { method: 'DELETE' });
    await load(month);
  };

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div
        variants={fadeInUpVariants}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
      >
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
            Budget Planner
          </h2>
          <p className="text-xs sm:text-sm text-[#4E665D]">
            Set overall and category caps with custom alert thresholds.
          </p>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          aria-label="Select budget month"
          className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 text-base sm:text-sm font-mono bg-white border border-[#CFDCD4] rounded-xl text-[#0D211B]"
        />
      </motion.div>

      {/* Month Comparison Summary */}
      <motion.div
        variants={fastStaggerContainerVariants}
        className="grid grid-cols-2 gap-3 sm:gap-4"
      >
        <motion.div
          variants={subtleScaleUpVariants}
          className="bg-[#0D211B] text-white rounded-3xl p-4 sm:p-5"
        >
          <p className="text-[11px] sm:text-xs text-[#C8F94E] font-semibold truncate">
            {formatMonthLabel(month)} Spend
          </p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1 truncate">
            <AnimatedRupee value={totalSpentPaise} fromPaise />
          </p>
        </motion.div>
        <motion.div
          variants={subtleScaleUpVariants}
          className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-5"
        >
          <p className="text-[11px] sm:text-xs text-[#4E665D] font-medium truncate">
            {prevMonth ? `${formatMonthLabel(prevMonth)} Spend` : 'Previous Month'}
          </p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#0D211B] mt-1 truncate">
            <AnimatedRupee value={prevTotalSpentPaise} fromPaise />
          </p>
        </motion.div>
      </motion.div>

      {/* Add / Update Budget Form */}
      <motion.form
        variants={fadeInUpVariants}
        onSubmit={handleSave}
        className="bg-white border border-[#DCE5DF] rounded-3xl p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4 items-end"
      >
        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Scope / Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          >
            <option value="Overall">Overall Monthly Budget</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Monthly Limit (₹)</label>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            required
            value={limitInr}
            onChange={(e) => setLimitInr(e.target.value)}
            placeholder="e.g., 2500"
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono tabular-nums bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0D211B] mb-1.5">Alert Threshold</label>
          <select
            value={alertThresholdPct}
            onChange={(e) => setAlertThresholdPct(Number(e.target.value))}
            className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
          >
            <option value={75}>Alert at 75%</option>
            <option value={80}>Alert at 80%</option>
            <option value={90}>Alert at 90%</option>
            <option value={100}>Alert at 100%</option>
          </select>
        </div>

        <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-end gap-2.5">
          {error && <span className="text-xs text-red-700">{error}</span>}
          <motion.button
            whileTap={{ scale: 0.96 }}
            whileHover={{ y: -1 }}
            transition={SPRING_SNAPPY}
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-2xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Budget Limit'}
          </motion.button>
        </div>
      </motion.form>

      {/* Budgets List */}
      <motion.div
        variants={fadeInUpVariants}
        className="bg-white border border-[#DCE5DF] rounded-3xl divide-y divide-[#EEF3F0] overflow-hidden"
      >
        {loading ? (
          <div className="p-8 text-center text-sm text-[#4E665D]">Loading budgets...</div>
        ) : budgets.length === 0 ? (
          <div className="p-8 sm:p-10 text-center">
            <p className="text-sm font-bold text-[#0D211B] mb-1">
              No budgets configured for {formatMonthLabel(month)}
            </p>
            <p className="text-xs text-[#4E665D]">
              Start with an Overall monthly cap and a Food budget (for example, ₹2,000) to track
              utilization.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {budgets.map((b) => {
              const barRatio = Math.min(1, b.utilizationPct / 100);
              const barColor =
                b.status === 'exceeded'
                  ? 'bg-red-600'
                  : b.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-[#00C875]';
              return (
                <motion.div
                  key={b.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.3, ease: EASE_PREMIUM }}
                  className="p-4 sm:p-6 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-bold text-[#0D211B]">
                          {b.category === 'Overall' ? 'Overall Monthly Budget' : b.category}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            b.status === 'exceeded'
                              ? 'text-red-700'
                              : b.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-[#008A50]'
                          }`}
                        >
                          {b.status === 'healthy' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          {b.status === 'exceeded'
                            ? 'Exceeded'
                            : b.status === 'warning'
                              ? `${b.alertThresholdPct}% crossed`
                              : 'On track'}
                        </span>
                      </div>
                      <p className="text-xs text-[#4E665D] mt-0.5 font-mono tabular-nums">
                        Alert {b.alertThresholdPct}% · Prior month:{' '}
                        {formatInrFromPaise(b.previousActualPaise)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 ml-auto">
                      <div className="text-right font-mono tabular-nums">
                        <p className="text-sm font-bold text-[#0D211B]">
                          {formatInrFromPaise(b.actualPaise)}{' '}
                          <span className="font-normal text-[#4E665D]">
                            / {formatInrFromPaise(b.limitPaise)}
                          </span>
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            b.remainingPaise >= 0 ? 'text-[#008A50]' : 'text-red-700'
                          }`}
                        >
                          {b.remainingPaise >= 0
                            ? `${formatInrFromPaise(b.remainingPaise)} left`
                            : `${formatInrFromPaise(Math.abs(b.remainingPaise))} over`}
                        </p>
                      </div>
                      <motion.button
                        whileTap={{ scale: 0.88 }}
                        onClick={() => handleDelete(b.id)}
                        aria-label={`Delete ${b.category} budget`}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4E665D] hover:text-red-600 hover:bg-red-50 rounded-xl cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </motion.button>
                    </div>
                  </div>

                  <div className="h-3 bg-[#E9F0EC] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: barRatio }}
                      transition={{ duration: 0.65, ease: EASE_PREMIUM }}
                      style={{ transformOrigin: '0% 50%' }}
                      className={`h-full w-full rounded-full ${barColor}`}
                    />
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </motion.div>
    </motion.div>
  );
}
