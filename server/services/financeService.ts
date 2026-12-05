import { findMany, type Row } from '../db/database.ts';

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transportation',
  'Education',
  'Accommodation',
  'Shopping',
  'Entertainment',
  'Healthcare',
  'Personal Care',
  'Mobile and Internet',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Monthly Allowance',
  'Scholarship',
  'Part-time Employment',
  'Internship',
  'Freelancing',
  'Other',
] as const;

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function paiseToInr(paise: number): number {
  return Math.round(paise) / 100;
}

export function inrToPaise(inr: number): number {
  return Math.round(inr * 100);
}

export interface DashboardSummary {
  month: string;
  previousMonth: string;
  monthlyIncomePaise: number;
  monthlyExpensePaise: number;
  remainingBalancePaise: number;
  allTimeNetBalancePaise: number;
  totalGoalSavingsPaise: number;
  savingsRatePct: number | null;
  previousMonthExpensePaise: number;
  expenseChangePct: number | null;
  transactionCountThisMonth: number;
  dataCoverage: {
    status: 'none' | 'limited' | 'adequate';
    recordedDays: number;
    message: string;
  };
  categorySpending: Array<{ category: string; totalPaise: number; count: number; sharePct: number }>;
  monthlyTrend: Array<{ month: string; incomePaise: number; expensePaise: number; savingsPaise: number }>;
  budgetSummary: {
    overallLimitPaise: number | null;
    totalAllocatedPaise: number;
    spentPaise: number;
    utilizationPct: number | null;
    alerts: Array<{ category: string; utilizationPct: number; thresholdPct: number; status: 'warning' | 'exceeded' }>;
  };
  goalsSummary: Array<{
    id: string;
    name: string;
    category: string;
    targetPaise: number;
    savedPaise: number;
    progressPct: number;
    targetDate: string;
    suggestedMonthlyPaise: number;
    isUnrealistic: boolean;
  }>;
  financialHealth: {
    available: boolean;
    score: number | null;
    label: string;
    reasonIfUnavailable?: string;
    methodologyNote: string;
    components: Array<{ name: string; score: number; maxScore: number; detail: string }>;
  };
  insights: Array<{ title: string; detail: string; basis: 'recorded_data' | 'budget_tracking' | 'savings_plan' }>;
  recentTransactions: Array<{
    id: string;
    type: 'income' | 'expense';
    amountPaise: number;
    category: string;
    paymentMethod: string;
    date: string;
    note: string;
    isRecurring: boolean;
  }>;
}

export interface MonthTotals {
  income_paise: number;
  expense_paise: number;
  tx_count: number;
  recorded_days: number;
}

/** Sums income/expense for the transactions of one month (YYYY-MM) from an in-memory list. */
export function totalsForMonth(txs: Row[], month: string): MonthTotals {
  const days = new Set<string>();
  let income = 0;
  let expense = 0;
  let count = 0;
  for (const t of txs) {
    if (String(t.date).slice(0, 7) !== month) continue;
    count++;
    days.add(t.date);
    if (t.type === 'income') income += t.amount_paise;
    else if (t.type === 'expense') expense += t.amount_paise;
  }
  return { income_paise: income, expense_paise: expense, tx_count: count, recorded_days: days.size };
}

/** Expense totals grouped by category for one month. */
export function expenseByCategory(
  txs: Row[],
  month: string
): Array<{ category: string; total_paise: number; cnt: number }> {
  const map = new Map<string, { category: string; total_paise: number; cnt: number }>();
  for (const t of txs) {
    if (t.type !== 'expense' || String(t.date).slice(0, 7) !== month) continue;
    const cur = map.get(t.category) ?? { category: t.category, total_paise: 0, cnt: 0 };
    cur.total_paise += t.amount_paise;
    cur.cnt += 1;
    map.set(t.category, cur);
  }
  return [...map.values()].sort((a, b) => b.total_paise - a.total_paise);
}

/** All of a user's transactions, newest first. */
export async function loadUserTransactions(userId: string): Promise<Row[]> {
  return findMany('transactions', { user_id: userId }, { sort: { date: -1, created_at: -1 } });
}

export async function buildDashboardSummary(
  userId: string,
  month = getCurrentMonthKey()
): Promise<DashboardSummary> {
  const previousMonth = getPreviousMonthKey(month);

  const allTx = await loadUserTransactions(userId);
  const monthTotals = totalsForMonth(allTx, month);
  const prevTotals = { expense_paise: totalsForMonth(allTx, previousMonth).expense_paise };
  const allTimeTotals = {
    net_paise: allTx.reduce((acc, t) => acc + (t.type === 'income' ? t.amount_paise : -t.amount_paise), 0),
  };
  const categoryRows = expenseByCategory(allTx, month);

  const categorySpending = categoryRows.map((r) => ({
    category: r.category,
    totalPaise: r.total_paise,
    count: r.cnt,
    sharePct:
      monthTotals.expense_paise > 0
        ? Math.round((r.total_paise / monthTotals.expense_paise) * 1000) / 10
        : 0,
  }));

  // 6-month trend
  const trendMonths: string[] = [];
  let cursor = month;
  for (let i = 0; i < 6; i++) {
    trendMonths.unshift(cursor);
    cursor = getPreviousMonthKey(cursor);
  }
  const monthlyTrend = trendMonths.map((m) => {
    const row = totalsForMonth(allTx, m);
    return {
      month: m,
      incomePaise: row.income_paise,
      expensePaise: row.expense_paise,
      savingsPaise: row.income_paise - row.expense_paise,
    };
  });

  // Budgets
  const budgetRows = (await findMany('budgets', { user_id: userId, month })) as Array<{
    category: string;
    limit_paise: number;
    alert_threshold_pct: number;
  }>;

  const overallBudgetRow = budgetRows.find((b) => b.category === 'Overall');
  const categoryBudgetSum = budgetRows
    .filter((b) => b.category !== 'Overall')
    .reduce((sum, b) => sum + b.limit_paise, 0);

  const effectiveBudgetLimit = overallBudgetRow
    ? overallBudgetRow.limit_paise
    : categoryBudgetSum > 0
      ? categoryBudgetSum
      : null;

  const catSpendMap = new Map(categorySpending.map((c) => [c.category, c.totalPaise]));
  const alerts: DashboardSummary['budgetSummary']['alerts'] = [];

  for (const b of budgetRows) {
    const spent =
      b.category === 'Overall' ? monthTotals.expense_paise : catSpendMap.get(b.category) || 0;
    const util = b.limit_paise > 0 ? Math.round((spent / b.limit_paise) * 100) : 0;
    if (util >= 100) {
      alerts.push({
        category: b.category,
        utilizationPct: util,
        thresholdPct: b.alert_threshold_pct,
        status: 'exceeded',
      });
    } else if (util >= b.alert_threshold_pct) {
      alerts.push({
        category: b.category,
        utilizationPct: util,
        thresholdPct: b.alert_threshold_pct,
        status: 'warning',
      });
    }
  }

  // Savings goals
  const goals = await findMany('savings_goals', { user_id: userId }, { sort: { target_date: 1 } });
  const contribs = goals.length
    ? await findMany('savings_contributions', { user_id: userId, goal_id: { $in: goals.map((g) => g.id) } })
    : [];
  const savedByGoal = new Map<string, number>();
  for (const c of contribs) savedByGoal.set(c.goal_id, (savedByGoal.get(c.goal_id) ?? 0) + c.amount_paise);
  const goalRows = goals.map((g) => ({
    id: g.id as string,
    name: g.name as string,
    category: g.category as string,
    target_paise: g.target_paise as number,
    target_date: g.target_date as string,
    saved_paise: savedByGoal.get(g.id) ?? 0,
  }));

  const totalGoalSavingsPaise = goalRows.reduce((acc, g) => acc + Math.max(0, g.saved_paise), 0);

  const now = new Date();
  const goalsSummary = goalRows.map((g) => {
    const remaining = Math.max(0, g.target_paise - g.saved_paise);
    const targetDt = new Date(g.target_date + 'T00:00:00');
    const monthsLeft = Math.max(
      1,
      Math.ceil((targetDt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44))
    );
    const suggestedMonthlyPaise = Math.ceil(remaining / monthsLeft);
    const isUnrealistic =
      remaining > 0 &&
      ((targetDt.getTime() < now.getTime()) ||
        (monthTotals.income_paise > 0 && suggestedMonthlyPaise > monthTotals.income_paise * 0.65));

    return {
      id: g.id,
      name: g.name,
      category: g.category,
      targetPaise: g.target_paise,
      savedPaise: Math.max(0, g.saved_paise),
      progressPct:
        g.target_paise > 0
          ? Math.min(100, Math.round((Math.max(0, g.saved_paise) / g.target_paise) * 1000) / 10)
          : 0,
      targetDate: g.target_date,
      suggestedMonthlyPaise,
      isUnrealistic,
    };
  });

  // Recent transactions
  const recentRows = allTx.slice(0, 8) as Array<{
    id: string;
    type: 'income' | 'expense';
    amount_paise: number;
    category: string;
    payment_method: string;
    date: string;
    note: string;
    is_recurring: number;
  }>;

  // Data coverage
  let dataCoverage: DashboardSummary['dataCoverage'];
  if (monthTotals.tx_count === 0) {
    dataCoverage = {
      status: 'none',
      recordedDays: 0,
      message: 'No transactions recorded for this month yet. Add your allowance and expenses to generate insights.',
    };
  } else if (monthTotals.tx_count < 4 || monthTotals.recorded_days < 3) {
    dataCoverage = {
      status: 'limited',
      recordedDays: monthTotals.recorded_days,
      message: `Limited coverage (${monthTotals.tx_count} entries across ${monthTotals.recorded_days} day${monthTotals.recorded_days === 1 ? '' : 's'}). Insights reflect only recorded entries.`,
    };
  } else {
    dataCoverage = {
      status: 'adequate',
      recordedDays: monthTotals.recorded_days,
      message: `Active coverage across ${monthTotals.recorded_days} days (${monthTotals.tx_count} entries recorded this month).`,
    };
  }

  // Remaining & savings rate
  const remainingBalancePaise = monthTotals.income_paise - monthTotals.expense_paise;
  const savingsRatePct =
    monthTotals.income_paise > 0
      ? Math.round((remainingBalancePaise / monthTotals.income_paise) * 1000) / 10
      : null;

  const expenseChangePct =
    prevTotals.expense_paise > 0
      ? Math.round(
          ((monthTotals.expense_paise - prevTotals.expense_paise) / prevTotals.expense_paise) * 1000
        ) / 10
      : null;

  // Transparent PennyWise Financial Health Indicator (NOT a credit score)
  let financialHealth: DashboardSummary['financialHealth'];
  if (monthTotals.income_paise === 0 || monthTotals.tx_count < 3) {
    financialHealth = {
      available: false,
      score: null,
      label: 'Unavailable',
      reasonIfUnavailable:
        'Record at least 1 income entry and 3 total transactions this month to calculate your PennyWise Financial Health Indicator.',
      methodologyNote:
        'Transparent internal metric (0–100) weighted across Budget Discipline (30), Savings Rate (30), Spending Control (20), and Emergency Buffer Progress (20). Not a credit score or official rating.',
      components: [],
    };
  } else {
    // 1. Budget Discipline (30 pts)
    let budgetScore = 18;
    let budgetDetail = 'No monthly budget configured yet (baseline score applied).';
    if (effectiveBudgetLimit && effectiveBudgetLimit > 0) {
      const ratio = monthTotals.expense_paise / effectiveBudgetLimit;
      if (ratio <= 0.85) {
        budgetScore = 30;
        budgetDetail = `Spending is at ${Math.round(ratio * 100)}% of your planned monthly budget.`;
      } else if (ratio <= 1.0) {
        budgetScore = 24;
        budgetDetail = `Within budget at ${Math.round(ratio * 100)}% utilization.`;
      } else {
        budgetScore = Math.max(5, Math.round(30 - (ratio - 1) * 40));
        budgetDetail = `Exceeded planned monthly budget (${Math.round(ratio * 100)}% used).`;
      }
    }

    // 2. Savings Consistency (30 pts)
    const rate = savingsRatePct ?? 0;
    const savingsScore =
      rate >= 25 ? 30 : rate >= 15 ? 24 : rate >= 5 ? 16 : rate > 0 ? 10 : 4;
    const savingsDetail =
      rate > 0
        ? `Retaining ${rate}% of recorded monthly income.`
        : 'Monthly expenses currently match or exceed recorded income.';

    // 3. Spending Stability / Concentration (20 pts)
    const topShare = categorySpending[0]?.sharePct ?? 0;
    const stabilityScore = topShare <= 45 ? 20 : topShare <= 65 ? 15 : 10;
    const stabilityDetail =
      categorySpending[0]
        ? `Top category (${categorySpending[0].category}) accounts for ${topShare}% of spending.`
        : 'No expense concentration yet.';

    // 4. Emergency / Goal Savings Progress (20 pts)
    const emergencyTarget = Math.max(monthTotals.expense_paise * 3, 500000); // at least ₹5,000 or 3x monthly spend
    const bufferRatio = totalGoalSavingsPaise / emergencyTarget;
    const bufferScore = Math.min(20, Math.round(bufferRatio * 20));
    const bufferDetail = `₹${(totalGoalSavingsPaise / 100).toLocaleString('en-IN')} contributed across savings goals.`;

    const totalScore = Math.min(100, budgetScore + savingsScore + stabilityScore + bufferScore);
    const label =
      totalScore >= 80
        ? 'Strong Discipline'
        : totalScore >= 60
          ? 'Steady Progress'
          : totalScore >= 40
            ? 'Needs Attention'
            : 'Tight Cash Flow';

    financialHealth = {
      available: true,
      score: totalScore,
      label,
      methodologyNote:
        'Transparent internal indicator (0–100): Budget Discipline (30) + Savings Rate (30) + Spending Balance (20) + Savings Buffer (20). Not a credit score or official rating.',
      components: [
        { name: 'Budget Discipline', score: budgetScore, maxScore: 30, detail: budgetDetail },
        { name: 'Savings Retention', score: savingsScore, maxScore: 30, detail: savingsDetail },
        { name: 'Spending Balance', score: stabilityScore, maxScore: 20, detail: stabilityDetail },
        { name: 'Savings Buffer', score: bufferScore, maxScore: 20, detail: bufferDetail },
      ],
    };
  }

  // Grounded Actionable Insights (only from real recorded data)
  const insights: DashboardSummary['insights'] = [];
  if (categorySpending.length > 0) {
    const top = categorySpending[0];
    insights.push({
      title: `Highest Spending Category: ${top.category}`,
      detail: `₹${(top.totalPaise / 100).toLocaleString('en-IN')} (${top.sharePct}% of recorded expenses across ${top.count} transactions).`,
      basis: 'recorded_data',
    });
  }
  if (expenseChangePct !== null) {
    const dir = expenseChangePct >= 0 ? 'higher' : 'lower';
    insights.push({
      title: `Month-over-Month Spending Shift`,
      detail: `Recorded expenses are ${Math.abs(expenseChangePct)}% ${dir} than ${previousMonth} (₹${(prevTotals.expense_paise / 100).toLocaleString('en-IN')}).`,
      basis: 'recorded_data',
    });
  }
  if (alerts.length > 0) {
    const first = alerts[0];
    insights.push({
      title: `Budget Alert: ${first.category}`,
      detail: `${first.category} has reached ${first.utilizationPct}% of its monthly limit (alert threshold: ${first.thresholdPct}%).`,
      basis: 'budget_tracking',
    });
  }
  if (goalsSummary.length > 0) {
    const nextGoal = goalsSummary[0];
    insights.push({
      title: `Upcoming Goal: ${nextGoal.name}`,
      detail: `${nextGoal.progressPct}% funded. Suggested pace: ₹${(nextGoal.suggestedMonthlyPaise / 100).toLocaleString('en-IN')}/month by ${nextGoal.targetDate}.`,
      basis: 'savings_plan',
    });
  }

  return {
    month,
    previousMonth,
    monthlyIncomePaise: monthTotals.income_paise,
    monthlyExpensePaise: monthTotals.expense_paise,
    remainingBalancePaise,
    allTimeNetBalancePaise: allTimeTotals.net_paise,
    totalGoalSavingsPaise,
    savingsRatePct,
    previousMonthExpensePaise: prevTotals.expense_paise,
    expenseChangePct,
    transactionCountThisMonth: monthTotals.tx_count,
    dataCoverage,
    categorySpending,
    monthlyTrend,
    budgetSummary: {
      overallLimitPaise: effectiveBudgetLimit,
      totalAllocatedPaise: categoryBudgetSum,
      spentPaise: monthTotals.expense_paise,
      utilizationPct:
        effectiveBudgetLimit && effectiveBudgetLimit > 0
          ? Math.round((monthTotals.expense_paise / effectiveBudgetLimit) * 1000) / 10
          : null,
      alerts,
    },
    goalsSummary,
    financialHealth,
    insights,
    recentTransactions: recentRows.map((r) => ({
      id: r.id,
      type: r.type,
      amountPaise: r.amount_paise,
      category: r.category,
      paymentMethod: r.payment_method,
      date: r.date,
      note: r.note,
      isRecurring: Boolean(r.is_recurring),
    })),
  };
}

// Deterministic financial calculators (rounded to integer paise)
export function calculateSimpleInterest(principalInr: number, annualRatePct: number, years: number) {
  const interest = (principalInr * annualRatePct * years) / 100;
  const total = principalInr + interest;
  return {
    principalInr: Math.round(principalInr * 100) / 100,
    interestEarnedInr: Math.round(interest * 100) / 100,
    maturityAmountInr: Math.round(total * 100) / 100,
    formula: 'SI = (P × R × T) / 100',
    disclaimer: 'Estimated calculation using hypothetical rate. Actual bank returns depend on published terms.',
  };
}

export function calculateCompoundInterest(
  principalInr: number,
  annualRatePct: number,
  years: number,
  compoundingPerYear = 4
) {
  const r = annualRatePct / 100;
  const amount = principalInr * Math.pow(1 + r / compoundingPerYear, compoundingPerYear * years);
  const interest = amount - principalInr;
  return {
    principalInr: Math.round(principalInr * 100) / 100,
    interestEarnedInr: Math.round(interest * 100) / 100,
    maturityAmountInr: Math.round(amount * 100) / 100,
    formula: `A = P × (1 + r/n)^(n×t) with n=${compoundingPerYear} (quarterly Indian bank standard)`,
    disclaimer: 'Estimated compound return. Pre-tax figure; TDS may apply above statutory interest thresholds.',
  };
}

export function calculateRecurringDeposit(
  monthlyDepositInr: number,
  annualRatePct: number,
  months: number
) {
  // Standard Indian bank quarterly-compounded RD formula
  const r = annualRatePct / 100;
  const n = 4;
  let maturity = 0;
  for (let m = 0; m < months; m++) {
    const remainingYears = (months - m) / 12;
    maturity += monthlyDepositInr * Math.pow(1 + r / n, n * remainingYears);
  }
  const invested = monthlyDepositInr * months;
  const interest = maturity - invested;
  return {
    totalInvestedInr: Math.round(invested * 100) / 100,
    interestEarnedInr: Math.round(interest * 100) / 100,
    maturityAmountInr: Math.round(maturity * 100) / 100,
    formula: 'Quarterly compounded monthly installments: Σ M × (1 + r/4)^(4 × t_i)',
    disclaimer: 'Estimated RD value using quarterly compounding. Check official bank RD terms for exact payout & premature penalties.',
  };
}

export function simulateDecisionScenario(params: {
  monthlySavingsInr: number;
  dailyExpenseCutInr: number;
  targetAmountInr: number;
  currentSavedInr: number;
  annualReturnPct: number;
}) {
  const extraMonthlyFromDailyCut = params.dailyExpenseCutInr * 30;
  const combinedMonthlyInr = params.monthlySavingsInr + extraMonthlyFromDailyCut;
  const remaining = Math.max(0, params.targetAmountInr - params.currentSavedInr);
  const monthlyRate = params.annualReturnPct / 100 / 12;

  const timeline: Array<{ month: number; baselineSaved: number; optimizedSaved: number; target: number }> = [];
  let baseBal = params.currentSavedInr;
  let optBal = params.currentSavedInr;
  let baselineMonths: number | null = remaining === 0 ? 0 : null;
  let optimizedMonths: number | null = remaining === 0 ? 0 : null;

  for (let m = 1; m <= 60; m++) {
    baseBal = baseBal * (1 + monthlyRate) + params.monthlySavingsInr;
    optBal = optBal * (1 + monthlyRate) + combinedMonthlyInr;
    if (baselineMonths === null && baseBal >= params.targetAmountInr) {
      baselineMonths = m;
    }
    if (optimizedMonths === null && optBal >= params.targetAmountInr) {
      optimizedMonths = m;
    }
    if (m <= 24 || m % 3 === 0) {
      timeline.push({
        month: m,
        baselineSaved: Math.round(baseBal),
        optimizedSaved: Math.round(optBal),
        target: Math.round(params.targetAmountInr),
      });
    }
    if (baselineMonths !== null && optimizedMonths !== null && m >= Math.max(baselineMonths, optimizedMonths) + 2 && m >= 12) {
      break;
    }
  }

  return {
    extraMonthlyFromDailyCutInr: Math.round(extraMonthlyFromDailyCut),
    combinedMonthlySavingsInr: Math.round(combinedMonthlyInr),
    baselineMonthsToGoal: baselineMonths,
    optimizedMonthsToGoal: optimizedMonths,
    monthsSaved:
      baselineMonths !== null && optimizedMonths !== null
        ? Math.max(0, baselineMonths - optimizedMonths)
        : null,
    projectedOneYearExtraInr: Math.round(extraMonthlyFromDailyCut * 12),
    timeline,
    assumptions: [
      `Assumes 30 days/month for daily expense reduction (₹${params.dailyExpenseCutInr}/day = ₹${Math.round(extraMonthlyFromDailyCut)}/month).`,
      `Assumes consistent monthly contributions and ${params.annualReturnPct}% p.a. illustrative return (not guaranteed).`,
    ],
    limitations:
      'Does not account for inflation, emergency withdrawals, or taxes. Treat as a planning estimate.',
  };
}
