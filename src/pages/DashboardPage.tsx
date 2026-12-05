import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Calculator,
  ChevronDown,
  Info,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../services/api';
import { AnimatedRupee } from '../components/AnimatedNumber';
import PennyTipCard from '../components/PennyTipCard';
import type { DashboardSummary, WorkspaceTab } from '../types';
import { formatInrFromPaise, formatMonthLabel, getCurrentMonth } from '../utils/format';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  fastStaggerContainerVariants,
  SPRING_SNAPPY,
  staggerContainerVariants,
  subtleScaleUpVariants,
  VIEWPORT_ONCE,
} from '../utils/motionPresets';

interface DashboardPageProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

export default function DashboardPage({ onNavigate }: DashboardPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [month, setMonth] = useState(getCurrentMonth());
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);

  const load = async (selectedMonth: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardSummary>(
        `/api/finance/dashboard?month=${encodeURIComponent(selectedMonth)}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
  }, [month]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 bg-[#DCE5DF]/60 rounded-3xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-72 bg-white border border-[#DCE5DF] rounded-3xl" />
          <div className="lg:col-span-5 h-72 bg-white border border-[#DCE5DF] rounded-3xl" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-white border border-red-200 rounded-3xl text-sm text-red-700">
        {error || 'Failed to load financial summary.'}
      </div>
    );
  }

  const trendChartData = data.monthlyTrend.map((m) => ({
    month: formatMonthLabel(m.month),
    Income: Math.round(m.incomePaise / 100),
    Expenses: Math.round(m.expensePaise / 100),
  }));

  const categoryChartData = data.categorySpending.slice(0, 6).map((c) => ({
    category: c.category,
    Amount: Math.round(c.totalPaise / 100),
  }));

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-6 sm:space-y-8"
    >
      {/* Signature Neo-Bank Pine Hero Balance Card */}
      <motion.section
        variants={fadeInUpVariants}
        className="relative overflow-hidden rounded-3xl bg-[#0D211B] text-white p-5 sm:p-8"
      >
        {/* Living Subtle Geometric Orbital Accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 220"
          fill="none"
          className="pointer-events-none absolute -right-12 -top-10 w-64 sm:w-80 opacity-25"
        >
          <motion.g
            style={{ transformOrigin: '240px 80px' }}
            animate={prefersReducedMotion ? undefined : { rotate: 360 }}
            transition={{ duration: 45, repeat: Infinity, ease: 'linear' }}
          >
            <circle cx="240" cy="80" r="110" stroke="#C8F94E" strokeWidth="1.5" strokeDasharray="8 10" />
            <circle cx="350" cy="80" r="4" fill="#C8F94E" />
          </motion.g>
          <motion.g
            style={{ transformOrigin: '240px 80px' }}
            animate={prefersReducedMotion ? undefined : { rotate: -360 }}
            transition={{ duration: 32, repeat: Infinity, ease: 'linear' }}
          >
            <circle cx="240" cy="80" r="70" stroke="#00C875" strokeWidth="1.5" strokeDasharray="6 8" />
          </motion.g>
        </svg>

        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#C8F94E] mb-1">
                {formatMonthLabel(data.month)} · Net Remaining Balance
              </p>
              <p
                className={`font-mono tabular-nums text-3xl sm:text-5xl font-semibold tracking-tight ${
                  data.remainingBalancePaise >= 0 ? 'text-white' : 'text-red-300'
                }`}
              >
                <AnimatedRupee value={data.remainingBalancePaise} fromPaise showSign />
              </p>
              <p className="text-xs text-[#9BB5AA] mt-1.5">{data.dataCoverage.message}</p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-label="Select dashboard month"
                className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-white/10 border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#C8F94E]"
              />
              <motion.button
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.94 }}
                transition={SPRING_SNAPPY}
                onClick={() => onNavigate('money')}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0D211B] bg-[#C8F94E] hover:bg-[#B8EE3A] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
                <span className="hidden sm:inline">Entry</span>
              </motion.button>
            </div>
          </div>

          {/* Integrated 3-Metric Strip */}
          <div className="grid grid-cols-3 gap-3 sm:gap-6 pt-5 border-t border-white/12">
            <div>
              <p className="text-[11px] sm:text-xs font-medium text-[#9BB5AA] mb-1">Income</p>
              <p className="font-mono tabular-nums text-base sm:text-xl font-semibold text-[#4ADE80] truncate">
                <AnimatedRupee value={data.monthlyIncomePaise} fromPaise />
              </p>
              <p className="text-[11px] text-[#9BB5AA] mt-0.5 truncate hidden sm:block">
                {data.savingsRatePct !== null
                  ? `${data.savingsRatePct}% retained`
                  : 'Add income to track'}
              </p>
            </div>

            <div>
              <p className="text-[11px] sm:text-xs font-medium text-[#9BB5AA] mb-1">Expenses</p>
              <p className="font-mono tabular-nums text-base sm:text-xl font-semibold text-white truncate">
                <AnimatedRupee value={data.monthlyExpensePaise} fromPaise />
              </p>
              <p className="text-[11px] text-[#9BB5AA] mt-0.5 truncate hidden sm:block">
                {data.expenseChangePct !== null
                  ? `${data.expenseChangePct > 0 ? '+' : ''}${data.expenseChangePct}% vs prior mo`
                  : 'No prior baseline'}
              </p>
            </div>

            <div>
              <p className="text-[11px] sm:text-xs font-medium text-[#9BB5AA] mb-1">Goal Savings</p>
              <p className="font-mono tabular-nums text-base sm:text-xl font-semibold text-[#C8F94E] truncate">
                <AnimatedRupee value={data.totalGoalSavingsPaise} fromPaise />
              </p>
              <p className="text-[11px] text-[#9BB5AA] mt-0.5 truncate hidden sm:block">
                {data.budgetSummary.utilizationPct !== null
                  ? `Budget ${data.budgetSummary.utilizationPct}% used`
                  : 'No monthly budget yet'}
              </p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Penny says — one friendly, useful nudge instead of a rail of buttons */}
      <PennyTipCard onNavigate={onNavigate} />

      {/* Recent Transactions & Goals Snapshot */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6"
      >
        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-bold text-[#0D211B]">Recent Transactions</h3>
            <button
              onClick={() => onNavigate('money')}
              className="text-xs font-bold text-[#008A50] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {data.recentTransactions.length === 0 ? (
            <p className="text-sm text-[#4E665D] py-6 text-center">No transactions recorded yet.</p>
          ) : (
            <motion.div
              variants={fastStaggerContainerVariants}
              className="divide-y divide-[#EEF3F0]"
            >
              {data.recentTransactions.map((tx) => (
                <motion.div
                  key={tx.id}
                  variants={fadeInUpVariants}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        tx.type === 'income'
                          ? 'bg-[#C8F94E]/45 text-[#0D211B]'
                          : 'bg-[#E9F0EC] text-[#0D211B]'
                      }`}
                    >
                      {tx.type === 'income' ? (
                        <ArrowDownRight className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0D211B] truncate">
                        {tx.note || tx.category}
                      </p>
                      <p className="text-xs text-[#4E665D]">
                        {tx.category} · {tx.paymentMethod} · {tx.date}
                      </p>
                    </div>
                  </div>
                  <p
                    className={`font-mono tabular-nums text-sm font-bold shrink-0 ${
                      tx.type === 'income' ? 'text-[#008A50]' : 'text-[#0D211B]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatInrFromPaise(tx.amountPaise)}
                  </p>
                </motion.div>
              ))}
            </motion.div>
          )}
        </motion.div>

        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-bold text-[#0D211B]">Savings Goals</h3>
            <button
              onClick={() => onNavigate('goals')}
              className="text-xs font-bold text-[#008A50] hover:underline cursor-pointer"
            >
              Manage goals
            </button>
          </div>

          {data.goalsSummary.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-[#4E665D] mb-3">No savings goals created yet.</p>
              <button
                onClick={() => onNavigate('goals')}
                className="min-h-[42px] px-4 py-2 text-xs font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer"
              >
                Create First Goal
              </button>
            </div>
          ) : (
            <motion.div variants={fastStaggerContainerVariants} className="space-y-4">
              {data.goalsSummary.slice(0, 4).map((g) => (
                <motion.div key={g.id} variants={fadeInUpVariants} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-bold text-[#0D211B] truncate">{g.name}</span>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#008A50]">
                      {g.progressPct}%
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#E9F0EC] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: Math.min(1, g.progressPct / 100) }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.65, ease: EASE_PREMIUM }}
                      style={{ transformOrigin: '0% 50%' }}
                      className="h-full w-full bg-[#00C875] rounded-full"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#4E665D] font-mono tabular-nums">
                    <span>
                      {formatInrFromPaise(g.savedPaise)} / {formatInrFromPaise(g.targetPaise)}
                    </span>
                    <span>Due {g.targetDate}</span>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}
        </motion.div>
      </motion.div>

      {/* Everything else, one tap away */}
      <motion.div variants={fadeInUpVariants} className="space-y-5 sm:space-y-6">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
          className="w-full min-h-[52px] flex items-center justify-between gap-3 px-5 py-3 bg-white border border-[#DCE5DF] hover:border-[#0D211B] rounded-2xl text-sm font-bold text-[#0D211B] transition-colors cursor-pointer"
        >
          <span>{showMore ? 'Hide detailed insights' : 'See detailed insights'}
            <span className="ml-2 text-xs font-medium text-[#4E665D] hidden sm:inline">
              Cash-flow trend · categories · health score
            </span>
          </span>
          <ChevronDown className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`} />
        </button>
        {showMore && (
          <div className="space-y-5 sm:space-y-6">

      {/* Charts Row */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6"
      >
        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-5">
            <h3 className="font-display text-lg font-bold text-[#0D211B]">
              6-Month Cash Flow Trend
            </h3>
            <p className="text-xs text-[#4E665D]">Recorded monthly income vs expenses (INR)</p>
          </div>
          {data.monthlyTrend.every((m) => m.incomePaise === 0 && m.expensePaise === 0) ? (
            <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#CFDCD4] bg-[#F4F7F5]/60 rounded-2xl p-6">
              <p className="text-sm font-bold text-[#0D211B] mb-1">No cash flow history yet</p>
              <p className="text-xs text-[#4E665D] max-w-xs mb-4">
                Add your monthly allowance and daily expenses to visualize your 6-month trend.
              </p>
              <button
                onClick={() => onNavigate('money')}
                className="min-h-[42px] px-4 py-2 text-xs font-bold text-[#C8F94E] bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer"
              >
                Log First Transaction
              </button>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#4E665D' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4E665D' }} />
                  <Tooltip formatter={(v) => `₹${Number(v ?? 0).toLocaleString('en-IN')}`} />
                  <Area
                    type="monotone"
                    dataKey="Income"
                    stroke="#00A862"
                    fill="#00C875"
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                  />
                  <Area
                    type="monotone"
                    dataKey="Expenses"
                    stroke="#0D211B"
                    fill="#0D211B"
                    fillOpacity={0.08}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6"
        >
          <div className="mb-5">
            <h3 className="font-display text-lg font-bold text-[#0D211B]">Category Breakdown</h3>
            <p className="text-xs text-[#4E665D]">
              Top expense categories in {formatMonthLabel(data.month)}
            </p>
          </div>
          {categoryChartData.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center border border-dashed border-[#CFDCD4] bg-[#F4F7F5]/60 rounded-2xl p-6">
              <p className="text-sm font-bold text-[#0D211B] mb-1">
                No expenses recorded this month
              </p>
              <p className="text-xs text-[#4E665D]">
                Expenses grouped by category will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryChartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#4E665D' }} />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={96}
                    tick={{ fontSize: 11, fill: '#0D211B' }}
                  />
                  <Tooltip formatter={(v) => `₹${Number(v ?? 0).toLocaleString('en-IN')}`} />
                  <Bar dataKey="Amount" fill="#00A862" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>
      </motion.div>

      {/* Financial Health Indicator + Actionable Insights */}
      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={VIEWPORT_ONCE}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6"
      >
        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-6 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0D211B]">
                PennyWise Habit Indicator
              </h3>
              <p className="text-xs text-[#4E665D]">
                Internal habit gauge — not a credit score or official rating
              </p>
            </div>
            {data.financialHealth.available && data.financialHealth.score !== null && (
              <div className="text-right">
                <span className="font-mono tabular-nums text-2xl font-bold text-[#008A50]">
                  {data.financialHealth.score}/100
                </span>
                <p className="text-xs font-semibold text-[#4E665D]">{data.financialHealth.label}</p>
              </div>
            )}
          </div>

          {!data.financialHealth.available ? (
            <div className="p-4 bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl text-sm text-[#4E665D]">
              <p className="font-bold text-[#0D211B] mb-1">Gauge currently unavailable</p>
              <p className="text-xs leading-relaxed">{data.financialHealth.reasonIfUnavailable}</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {data.financialHealth.components.map((c) => (
                <div key={c.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-bold text-[#0D211B]">{c.name}</span>
                    <span className="font-mono tabular-nums text-[#4E665D]">
                      {c.score} / {c.maxScore}
                    </span>
                  </div>
                  <div className="h-2.5 bg-[#E9F0EC] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: Math.min(1, c.score / c.maxScore) }}
                      viewport={VIEWPORT_ONCE}
                      transition={{ duration: 0.65, ease: EASE_PREMIUM }}
                      style={{ transformOrigin: '0% 50%' }}
                      className="h-full w-full bg-[#00A862] rounded-full"
                    />
                  </div>
                  <p className="text-xs text-[#4E665D] mt-1">{c.detail}</p>
                </div>
              ))}
            </div>
          )}

          <p className="mt-4 pt-3 border-t border-[#EEF3F0] text-[11px] text-[#4E665D] flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#008A50]" />
            <span>{data.financialHealth.methodologyNote}</span>
          </p>
        </motion.div>

        <motion.div
          variants={fadeInUpVariants}
          className="lg:col-span-6 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 flex flex-col justify-between"
        >
          <div>
            <h3 className="font-display text-lg font-bold text-[#0D211B] mb-1">
              Actionable Observations
            </h3>
            <p className="text-xs text-[#4E665D] mb-4">
              Generated strictly from your recorded transactions, budgets, and goals
            </p>

            {data.insights.length === 0 ? (
              <div className="p-4 bg-[#F4F7F5] border border-[#DCE5DF] rounded-2xl text-xs text-[#4E665D]">
                No observations available yet. Record your monthly allowance and a few expenses to
                surface spending patterns and budget alerts.
              </div>
            ) : (
              <div className="divide-y divide-[#EEF3F0]">
                {data.insights.map((ins) => (
                  <div key={ins.title} className="py-3 first:pt-0">
                    <p className="text-sm font-bold text-[#0D211B]">{ins.title}</p>
                    <p className="text-xs text-[#4E665D] mt-0.5 leading-relaxed">{ins.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data.budgetSummary.alerts.length > 0 && (
            <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-bold">Active Budget Threshold Alerts</p>
                <p className="mt-0.5">
                  {data.budgetSummary.alerts
                    .map((a) => `${a.category} (${a.utilizationPct}%)`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
          </div>
        )}
      </motion.div>

    </motion.div>
  );
}
