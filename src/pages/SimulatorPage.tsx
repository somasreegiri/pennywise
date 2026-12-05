import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../services/api';
import { AnimatedRupee } from '../components/AnimatedNumber';
import { formatInr } from '../utils/format';
import {
  EASE_PREMIUM,
  fadeInUpVariants,
  SPRING_SNAPPY,
  staggerContainerVariants,
} from '../utils/motionPresets';

type CalcTab =
  | 'decision'
  | 'fd'
  | 'rd'
  | 'simple'
  | 'compound'
  | 'budget_cut'
  | 'goal_time';

const SIM_TABS: Array<{ id: CalcTab; label: string }> = [
  { id: 'decision', label: 'Decision Sim' },
  { id: 'fd', label: 'Fixed Deposit' },
  { id: 'rd', label: 'Recurring Deposit' },
  { id: 'compound', label: 'Compound' },
  { id: 'simple', label: 'Simple Interest' },
  { id: 'budget_cut', label: 'Daily Cut' },
  { id: 'goal_time', label: 'Goal Time' },
];

export default function SimulatorPage() {
  const [tab, setTab] = useState<CalcTab>('decision');

  const [monthlySavings, setMonthlySavings] = useState(2500);
  const [dailyCut, setDailyCut] = useState(50);
  const [targetAmount, setTargetAmount] = useState(60000);
  const [currentSaved, setCurrentSaved] = useState(5000);
  const [returnRate, setReturnRate] = useState(6.5);
  const [simResult, setSimResult] = useState<{
    extraMonthlyFromDailyCutInr: number;
    combinedMonthlySavingsInr: number;
    baselineMonthsToGoal: number | null;
    optimizedMonthsToGoal: number | null;
    monthsSaved: number | null;
    projectedOneYearExtraInr: number;
    timeline: Array<{ month: number; baselineSaved: number; optimizedSaved: number; target: number }>;
    assumptions: string[];
    limitations: string;
  } | null>(null);

  const [principal, setPrincipal] = useState(25000);
  const [monthlyRd, setMonthlyRd] = useState(1500);
  const [rate, setRate] = useState(6.8);
  const [years, setYears] = useState(2);
  const [rdMonths, setRdMonths] = useState(24);
  const [calcOutput, setCalcOutput] = useState<{
    principalInr?: number;
    totalInvestedInr?: number;
    interestEarnedInr: number;
    maturityAmountInr: number;
    formula: string;
    disclaimer: string;
  } | null>(null);

  const runDecisionSim = async () => {
    const res = await apiRequest<typeof simResult>('/api/finance/simulator/calculate', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'decision_scenario',
        monthlySavingsInr: monthlySavings,
        dailyExpenseCutInr: dailyCut,
        targetAmountInr: targetAmount,
        currentSavedInr: currentSaved,
        annualReturnPct: returnRate,
      }),
    });
    setSimResult(res);
  };

  const runCalculator = async () => {
    if (tab === 'simple') {
      const res = await apiRequest<typeof calcOutput>('/api/finance/simulator/calculate', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'simple_interest',
          principalInr: principal,
          annualRatePct: rate,
          years,
        }),
      });
      setCalcOutput(res);
    } else if (tab === 'compound' || tab === 'fd') {
      const res = await apiRequest<typeof calcOutput>('/api/finance/simulator/calculate', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'compound_interest',
          principalInr: principal,
          annualRatePct: rate,
          years,
          compoundingPerYear: 4,
        }),
      });
      setCalcOutput(res);
    } else if (tab === 'rd') {
      const res = await apiRequest<typeof calcOutput>('/api/finance/simulator/calculate', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'recurring_deposit',
          monthlyDepositInr: monthlyRd,
          annualRatePct: rate,
          months: rdMonths,
        }),
      });
      setCalcOutput(res);
    }
  };

  useEffect(() => {
    if (tab === 'decision' || tab === 'budget_cut' || tab === 'goal_time') {
      runDecisionSim();
    } else {
      runCalculator();
    }
  }, [
    tab,
    monthlySavings,
    dailyCut,
    targetAmount,
    currentSaved,
    returnRate,
    principal,
    monthlyRd,
    rate,
    years,
    rdMonths,
  ]);

  const isDecisionTab = tab === 'decision' || tab === 'budget_cut' || tab === 'goal_time';

  return (
    <motion.div
      variants={staggerContainerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-5 sm:space-y-6"
    >
      <motion.div variants={fadeInUpVariants}>
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0D211B]">
          Financial Calculators & Decision Simulator
        </h2>
        <p className="text-xs sm:text-sm text-[#4E665D]">
          Slide to test daily cuts, laptop timelines, FD/RD maturities, and compounding live.
        </p>
      </motion.div>

      {/* Mobile Horizontal Swipeable / Desktop Spring Segmented Tab Strip */}
      <motion.div
        variants={fadeInUpVariants}
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-1"
      >
        <div className="inline-flex p-1 bg-[#E9F0EC] rounded-2xl shrink-0">
          {SIM_TABS.map((item) => (
            <motion.button
              key={item.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => setTab(item.id)}
              className={`relative z-10 min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id ? 'text-[#C8F94E]' : 'text-[#4E665D] hover:text-[#0D211B]'
              }`}
            >
              {tab === item.id && (
                <motion.span
                  layoutId="simulatorActiveTabPill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 bg-[#0D211B] rounded-xl -z-10"
                />
              )}
              {item.label}
            </motion.button>
          ))}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {isDecisionTab ? (
          <motion.div
            key="decision-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_PREMIUM }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6"
          >
            <div className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-5">
              <div>
                <h3 className="font-display text-base font-bold text-[#0D211B]">
                  Scenario Parameters
                </h3>
                <p className="text-xs text-[#4E665D]">Tap a student preset or drag the sliders.</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    setTargetAmount(60000);
                    setCurrentSaved(5000);
                    setMonthlySavings(2500);
                    setDailyCut(50);
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-[#E9F0EC] hover:bg-[#C8F94E] text-[#0D211B] rounded-xl transition-colors cursor-pointer"
                >
                  ₹60k Laptop + Cut ₹50/day
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    setTargetAmount(25000);
                    setCurrentSaved(2000);
                    setMonthlySavings(1500);
                    setDailyCut(30);
                  }}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold bg-[#E9F0EC] hover:bg-[#C8F94E] text-[#0D211B] rounded-xl transition-colors cursor-pointer"
                >
                  ₹25k Emergency Fund
                </motion.button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-bold text-[#0D211B]">Target Goal Amount</label>
                    <span className="font-mono font-bold text-[#0D211B]">
                      {formatInr(targetAmount)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5000}
                    max={250000}
                    step={1000}
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                    className="w-full h-2 accent-[#0D211B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-bold text-[#0D211B]">Already Saved</label>
                    <span className="font-mono font-bold text-[#0D211B]">
                      {formatInr(currentSaved)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(targetAmount, 5000)}
                    step={500}
                    value={Math.min(currentSaved, targetAmount)}
                    onChange={(e) => setCurrentSaved(Number(e.target.value))}
                    className="w-full h-2 accent-[#008A50] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-bold text-[#0D211B]">Current Monthly Saving</label>
                    <span className="font-mono font-bold text-[#0D211B]">
                      {formatInr(monthlySavings)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={25000}
                    step={250}
                    value={monthlySavings}
                    onChange={(e) => setMonthlySavings(Number(e.target.value))}
                    className="w-full h-2 accent-[#008A50] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-bold text-[#0D211B]">Daily Expense Cut</label>
                    <span className="font-mono font-bold text-[#008A50]">
                      {formatInr(dailyCut)} / day
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={300}
                    step={10}
                    value={dailyCut}
                    onChange={(e) => setDailyCut(Number(e.target.value))}
                    className="w-full h-2 accent-[#00A862] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1.5">
                    <label className="font-bold text-[#0D211B]">
                      Hypothetical Annual Return
                    </label>
                    <span className="font-mono font-bold text-[#0D211B]">{returnRate}% p.a.</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.5}
                    value={returnRate}
                    onChange={(e) => setReturnRate(Number(e.target.value))}
                    className="w-full h-2 accent-[#0D211B] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-6">
              {simResult && (
                <>
                  <div className="grid grid-cols-3 gap-3 sm:gap-4 p-4 sm:p-5 rounded-2xl bg-[#0D211B] text-white">
                    <div>
                      <p className="text-[11px] sm:text-xs text-[#9BB5AA]">Baseline</p>
                      <p className="font-mono tabular-nums text-base sm:text-xl font-bold mt-0.5">
                        {simResult.baselineMonthsToGoal !== null
                          ? `${simResult.baselineMonthsToGoal} mo`
                          : '60+ mo'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] sm:text-xs text-[#C8F94E]">With Trim</p>
                      <p className="font-mono tabular-nums text-base sm:text-xl font-bold text-[#C8F94E] mt-0.5">
                        {simResult.optimizedMonthsToGoal !== null
                          ? `${simResult.optimizedMonthsToGoal} mo`
                          : '60+ mo'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] sm:text-xs text-[#9BB5AA]">1-Yr Extra</p>
                      <p className="font-mono tabular-nums text-base sm:text-xl font-bold text-[#4ADE80] mt-0.5 truncate">
                        <AnimatedRupee value={simResult.projectedOneYearExtraInr} showSign />
                      </p>
                    </div>
                  </div>

                  <div className="h-60 sm:h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={simResult.timeline}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" />
                        <XAxis dataKey="month" tickFormatter={(m) => `M${m}`} tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatInr(Number(v ?? 0))} />
                        <Legend />
                        <Line
                          type="monotone"
                          dataKey="baselineSaved"
                          name="Baseline"
                          stroke="#6B7F77"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="optimizedSaved"
                          name="Optimized"
                          stroke="#00A862"
                          strokeWidth={2.5}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="target"
                          name="Target"
                          stroke="#0D211B"
                          strokeDasharray="5 5"
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="pt-4 border-t border-[#EEF3F0] text-xs text-[#4E665D] space-y-1">
                    <p className="font-bold text-[#0D211B]">Assumptions & Limitations</p>
                    {simResult.assumptions.map((a, i) => (
                      <p key={i}>• {a}</p>
                    ))}
                    <p>{simResult.limitations}</p>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="deposit-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_PREMIUM }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6"
          >
            <div className="lg:col-span-5 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0D211B]">
                {tab === 'fd'
                  ? 'Fixed Deposit (Quarterly Compounding)'
                  : tab === 'rd'
                    ? 'Recurring Deposit (Monthly Contribution)'
                    : tab === 'compound'
                      ? 'Compound Interest Calculator'
                      : 'Simple Interest Calculator'}
              </h3>

              {tab === 'rd' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
                      Monthly RD Deposit (₹)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={100}
                      value={monthlyRd}
                      onChange={(e) => setMonthlyRd(Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
                      Tenure (Months)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={6}
                      max={120}
                      value={rdMonths}
                      onChange={(e) => setRdMonths(Number(e.target.value) || 6)}
                      className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
                      Principal Amount (₹)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={100}
                      value={principal}
                      onChange={(e) => setPrincipal(Number(e.target.value) || 0)}
                      className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
                      Duration (Years)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min={0.5}
                      max={30}
                      value={years}
                      onChange={(e) => setYears(Number(e.target.value) || 1)}
                      className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0D211B] mb-1.5">
                  Hypothetical Annual Interest Rate (% p.a.)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={0.5}
                  max={20}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-[#F4F7F5] border border-[#CFDCD4] rounded-xl focus:bg-white focus:outline-none focus:border-[#00A862]"
                />
                <p className="text-[11px] text-[#4E665D] mt-1.5">
                  Hypothetical rate for estimation. Verify actual bank slabs in the Banking Hub.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#DCE5DF] rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-6">
              {calcOutput && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-5 rounded-2xl bg-[#0D211B] text-white">
                    <div>
                      <p className="text-xs text-[#9BB5AA]">Total Invested</p>
                      <p className="font-mono tabular-nums text-2xl font-bold mt-1">
                        <AnimatedRupee
                          value={calcOutput.totalInvestedInr ?? calcOutput.principalInr ?? 0}
                        />
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#4ADE80]">Est. Interest Earned</p>
                      <p className="font-mono tabular-nums text-2xl font-bold text-[#4ADE80] mt-1">
                        <AnimatedRupee value={calcOutput.interestEarnedInr} showSign />
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#C8F94E]">Est. Maturity Value</p>
                      <p className="font-mono tabular-nums text-2xl font-bold text-[#C8F94E] mt-1">
                        <AnimatedRupee value={calcOutput.maturityAmountInr} />
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#EEF3F0] space-y-2 text-xs text-[#4E665D]">
                    <p>
                      <strong className="text-[#0D211B]">Calculation Method: </strong>
                      <span className="font-mono">{calcOutput.formula}</span>
                    </p>
                    <p>{calcOutput.disclaimer}</p>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
