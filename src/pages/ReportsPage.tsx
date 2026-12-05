import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedRupee } from '../components/AnimatedNumber';
import { apiRequest, downloadCsvReport } from '../services/api';
import type { DashboardSummary } from '../types';
import { formatInrFromPaise, formatMonthLabel, getCurrentMonth } from '../utils/format';
import {
  EASE_PREMIUM,
  SPRING_SNAPPY,
  fadeInUpVariants,
  staggerContainerVariants,
} from '../utils/motionPresets';

interface ReportPayload extends DashboardSummary {
  weeklyBreakdown: Array<{
    week_num: number;
    income_paise: number;
    expense_paise: number;
  }>;
}

export default function ReportsPage() {
  const [month, setMonth] = useState(getCurrentMonth());
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = async (m: string) => {
    setLoading(true);
    try {
      const data = await apiRequest<ReportPayload>(
        `/api/finance/reports?month=${encodeURIComponent(m)}`
      );
      setReport(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
  }, [month]);

  const handleCsvExport = async () => {
    setExporting(true);
    try {
      await downloadCsvReport(month);
    } finally {
      setExporting(false);
    }
  };

  const weeklyChart = (report?.weeklyBreakdown || []).map((w) => ({
    week: `Week ${w.week_num}`,
    Income: Math.round(w.income_paise / 100),
    Expenses: Math.round(w.expense_paise / 100),
  }));

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div
        variants={fadeInUpVariants}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print"
      >
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0D211B]">
            Financial Reports & Exports
          </h2>
          <p className="text-sm text-[#4E665D] mt-0.5">
            Weekly and monthly summaries computed strictly from your authenticated ledger. CSV exports are protected against spreadsheet formula injection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="min-h-[44px] flex-1 sm:flex-none px-3.5 py-2 text-base sm:text-xs font-mono bg-white border border-[#CFDCD4] rounded-xl"
          />
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={handleCsvExport}
            disabled={exporting}
            className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D211B] bg-white border border-[#CFDCD4] hover:border-[#0D211B] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Download CSV'}
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={() => window.print()}
            className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D211B] hover:bg-[#17352B] rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </motion.button>
        </div>
      </motion.div>

      {loading || !report ? (
        <div className="space-y-4">
          <div className="h-36 rounded-3xl bg-white border border-[#DCE5DF] animate-pulse" />
          <div className="h-64 rounded-3xl bg-white border border-[#DCE5DF] animate-pulse" />
        </div>
      ) : (
        <motion.div variants={fadeInUpVariants} className="space-y-5 sm:space-y-6">
          <div className="bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#DCE5DF]">
              <div>
                <p className="text-xs font-semibold text-[#008A50]">PennyWise Personal Statement</p>
                <h3 className="font-display text-xl font-bold text-[#0D211B]">
                  Monthly Financial Summary · {formatMonthLabel(report.month)}
                </h3>
              </div>
              <span className="text-xs text-[#4E665D]">{report.dataCoverage.message}</span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              <motion.div
                whileHover={{ y: -2 }}
                transition={SPRING_SNAPPY}
                className="p-4 rounded-2xl bg-[#F4F7F5] border border-[#DCE5DF]/70"
              >
                <p className="text-xs text-[#4E665D]">Recorded Income</p>
                <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#008A50] mt-1">
                  <AnimatedRupee value={report.monthlyIncomePaise} fromPaise />
                </p>
              </motion.div>
              <motion.div
                whileHover={{ y: -2 }}
                transition={SPRING_SNAPPY}
                className="p-4 rounded-2xl bg-[#F4F7F5] border border-[#DCE5DF]/70"
              >
                <p className="text-xs text-[#4E665D]">Recorded Expenses</p>
                <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#0D211B] mt-1">
                  <AnimatedRupee value={report.monthlyExpensePaise} fromPaise />
                </p>
              </motion.div>
              <motion.div
                whileHover={{ y: -2 }}
                transition={SPRING_SNAPPY}
                className="p-4 rounded-2xl bg-[#0D211B] text-white"
              >
                <p className="text-xs text-[#9CC7B4]">Net Monthly Savings</p>
                <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#C8F94E] mt-1">
                  <AnimatedRupee value={report.remainingBalancePaise} fromPaise showSign />
                </p>
              </motion.div>
              <motion.div
                whileHover={{ y: -2 }}
                transition={SPRING_SNAPPY}
                className="p-4 rounded-2xl bg-[#F4F7F5] border border-[#DCE5DF]/70"
              >
                <p className="text-xs text-[#4E665D]">Prior Month Expenses</p>
                <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#4E665D] mt-1">
                  <AnimatedRupee value={report.previousMonthExpensePaise} fromPaise />
                </p>
              </motion.div>
            </div>

            {weeklyChart.length > 0 && (
              <div className="pt-4 border-t border-[#EEF3F0]">
                <h4 className="font-display text-sm font-semibold text-[#0D211B] mb-4">
                  Weekly Income vs Expenses ({formatMonthLabel(report.month)})
                </h4>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE5DF" />
                      <XAxis dataKey="week" tick={{ fontSize: 12, fill: '#4E665D' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#4E665D' }} />
                      <Tooltip formatter={(v) => `₹${Number(v ?? 0).toLocaleString('en-IN')}`} />
                      <Legend />
                      <Bar dataKey="Income" fill="#008A50" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Expenses" fill="#0D211B" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Category Breakdown with Animated Share Bars */}
            <div className="pt-4 border-t border-[#EEF3F0]">
              <h4 className="font-display text-sm font-semibold text-[#0D211B] mb-4">
                Category-Wise Expense Breakdown
              </h4>
              {report.categorySpending.length === 0 ? (
                <p className="text-xs text-[#4E665D]">No expenses recorded in this month.</p>
              ) : (
                <div className="space-y-3.5">
                  {report.categorySpending.map((c, idx) => (
                    <div key={c.category} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#0D211B]">{c.category}</span>
                          <span className="ml-2 text-[#4E665D] font-mono">
                            {c.count} {c.count === 1 ? 'entry' : 'entries'} · {c.sharePct}%
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#0D211B] shrink-0">
                          {formatInrFromPaise(c.totalPaise)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#E9F0EC] overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: Math.min(1, Math.max(0.03, c.sharePct / 100)) }}
                          transition={{ duration: 0.65, delay: idx * 0.05, ease: EASE_PREMIUM }}
                          style={{ transformOrigin: 'left center' }}
                          className="h-full w-full rounded-full bg-gradient-to-r from-[#0D211B] to-[#008A50]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
