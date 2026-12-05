import { z } from 'zod';
import {
  deleteGoalCascade,
  deleteMany,
  deleteOne,
  findMany,
  findOne,
  insertOne,
  nowStr,
  updateMany,
  updateOne,
  col,
  isDuplicateKeyError,
} from '../db/database.ts';
import { createRouter } from '../utils/asyncRouter.ts';
import { generateId, sanitizeCsvCell } from '../security/crypto.ts';
import { createNotification, requireAuth } from '../middleware/auth.ts';
import {
  buildDashboardSummary,
  calculateCompoundInterest,
  calculateRecurringDeposit,
  calculateSimpleInterest,
  EXPENSE_CATEGORIES,
  expenseByCategory,
  getCurrentMonthKey,
  getPreviousMonthKey,
  INCOME_CATEGORIES,
  inrToPaise,
  loadUserTransactions,
  simulateDecisionScenario,
  totalsForMonth,
} from '../services/financeService.ts';

const router = createRouter();
router.use(requireAuth);

// ================= DASHBOARD =================
router.get('/dashboard', async (req, res) => {
  const monthParam =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : getCurrentMonthKey();

  const summary = await buildDashboardSummary(req.user!.id, monthParam);
  res.json(summary);
});

// ================= TRANSACTIONS =================
const txSchema = z.object({
  type: z.enum(['income', 'expense']),
  amountInr: z.number().positive().max(100000000),
  category: z.string().trim().min(1).max(60),
  paymentMethod: z.enum(['UPI', 'Debit Card', 'Cash', 'Net Banking', 'Credit Card', 'Other']).default('UPI'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().trim().max(240).optional().default(''),
  isRecurring: z.boolean().optional().default(false),
  recurrenceInterval: z.enum(['weekly', 'monthly', 'semester']).nullable().optional().default(null),
  idempotencyKey: z.string().trim().max(80).optional(),
});

router.get('/transactions', async (req, res) => {
  const userId = req.user!.id;
  const type = typeof req.query.type === 'string' && ['income', 'expense'].includes(req.query.type)
    ? req.query.type
    : null;
  const category = typeof req.query.category === 'string' && req.query.category !== 'All'
    ? req.query.category
    : null;
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const filter: Record<string, unknown> = { user_id: userId };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (month) filter.date = { $regex: `^${month}-` };

  let rows = await findMany('transactions', filter, { sort: { date: -1, created_at: -1, _id: -1 } });
  if (search) {
    rows = rows.filter(
      (r) =>
        String(r.note ?? '').toLowerCase().includes(search) ||
        String(r.category ?? '').toLowerCase().includes(search) ||
        String(r.payment_method ?? '').toLowerCase().includes(search)
    );
  }
  rows = rows.slice(0, 300);

  // Frequent categories for quick-add UX
  const freq = new Map<string, { category: string; type: string; cnt: number }>();
  for (const t of await findMany('transactions', { user_id: userId })) {
    const key = `${t.category}\u0000${t.type}`;
    const cur = freq.get(key) ?? { category: t.category, type: t.type, cnt: 0 };
    cur.cnt += 1;
    freq.set(key, cur);
  }
  const frequentCats = [...freq.values()].sort((a, b) => b.cnt - a.cnt).slice(0, 6);

  res.json({
    transactions: rows.map((r) => ({
      id: r.id,
      type: r.type,
      amountPaise: r.amount_paise,
      category: r.category,
      paymentMethod: r.payment_method,
      date: r.date,
      note: r.note,
      isRecurring: Boolean(r.is_recurring),
      recurrenceInterval: r.recurrence_interval,
      createdAt: r.created_at,
    })),
    frequentCategories: frequentCats,
    categories: {
      expense: EXPENSE_CATEGORIES,
      income: INCOME_CATEGORIES,
    },
  });
});

async function checkBudgetThresholdAlerts(userId: string, month: string, category: string) {
  const budgets = (await findMany('budgets', {
    user_id: userId,
    month,
    category: { $in: [category, 'Overall'] },
  })) as Array<{ category: string; limit_paise: number; alert_threshold_pct: number }>;
  if (budgets.length === 0) return;

  const allTx = await loadUserTransactions(userId);
  const monthTotals = totalsForMonth(allTx, month);
  const byCat = new Map(expenseByCategory(allTx, month).map((c) => [c.category, c.total_paise]));

  for (const b of budgets) {
    const spent = b.category === 'Overall' ? monthTotals.expense_paise : byCat.get(category) || 0;
    const spentRow = { s: spent };

    const utilPct = Math.round((spentRow.s / b.limit_paise) * 100);
    if (utilPct >= 100) {
      createNotification(
        userId,
        'budget_alert',
        `${b.category} budget exceeded (${utilPct}%)`,
        `Your recorded ${b.category.toLowerCase()} spending in ${month} reached ₹${(spentRow.s / 100).toLocaleString('en-IN')} against a ₹${(b.limit_paise / 100).toLocaleString('en-IN')} limit.`
      );
    } else if (utilPct >= b.alert_threshold_pct) {
      createNotification(
        userId,
        'budget_alert',
        `${b.category} budget reached ${utilPct}%`,
        `Alert threshold (${b.alert_threshold_pct}%) crossed for ${b.category} in ${month}.`
      );
    }
  }
}

router.post('/transactions', async (req, res) => {
  const parsed = txSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction data.' });
    return;
  }

  const d = parsed.data;
  const userId = req.user!.id;
  const amountPaise = inrToPaise(d.amountInr);
  if (amountPaise <= 0) {
    res.status(400).json({ error: 'Amount must be greater than ₹0.' });
    return;
  }

  // Idempotency protection
  if (d.idempotencyKey) {
    const existing = await findOne('transactions', { user_id: userId, idempotency_key: d.idempotencyKey });
    if (existing) {
      res.status(200).json({ id: existing.id, deduplicated: true });
      return;
    }
  }

  const id = generateId();
  try {
    await insertOne('transactions', {
      id,
      user_id: userId,
      type: d.type,
      amount_paise: amountPaise,
      category: d.category,
      payment_method: d.paymentMethod,
      date: d.date,
      note: d.note,
      is_recurring: d.isRecurring ? 1 : 0,
      recurrence_interval: d.isRecurring ? d.recurrenceInterval || 'monthly' : null,
      idempotency_key: d.idempotencyKey || null,
    });
  } catch (err) {
    if (isDuplicateKeyError(err) && d.idempotencyKey) {
      const dup = await findOne('transactions', { user_id: userId, idempotency_key: d.idempotencyKey });
      res.status(200).json({ id: dup?.id, deduplicated: true });
      return;
    }
    throw err;
  }

  if (d.type === 'expense') {
    await checkBudgetThresholdAlerts(userId, d.date.slice(0, 7), d.category);
  }

  res.status(201).json({
    id,
    type: d.type,
    amountPaise,
    category: d.category,
    paymentMethod: d.paymentMethod,
    date: d.date,
    note: d.note,
    isRecurring: d.isRecurring,
  });
});

router.put('/transactions/:id', async (req, res) => {
  const parsed = txSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction update.' });
    return;
  }
  const d = parsed.data;
  const amountPaise = inrToPaise(d.amountInr);
  const matched = await updateOne(
    'transactions',
    { id: String(req.params.id), user_id: req.user!.id },
    {
      type: d.type,
      amount_paise: amountPaise,
      category: d.category,
      payment_method: d.paymentMethod,
      date: d.date,
      note: d.note,
      is_recurring: d.isRecurring ? 1 : 0,
      recurrence_interval: d.isRecurring ? d.recurrenceInterval || 'monthly' : null,
    }
  );

  if (matched === 0) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  res.json({ ok: true });
});

router.post('/transactions/:id/duplicate', async (req, res) => {
  const original = await findOne('transactions', { id: String(req.params.id), user_id: req.user!.id });

  if (!original) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const newId = generateId();
  await insertOne('transactions', {
    id: newId,
    user_id: req.user!.id,
    type: original.type,
    amount_paise: original.amount_paise,
    category: original.category,
    payment_method: original.payment_method,
    date: today,
    note: original.note,
    is_recurring: original.is_recurring,
    recurrence_interval: original.recurrence_interval,
  });

  res.status(201).json({ id: newId });
});

router.delete('/transactions/:id', async (req, res) => {
  const deleted = await deleteOne('transactions', { id: String(req.params.id), user_id: req.user!.id });
  if (deleted === 0) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  res.json({ ok: true });
});

// ================= BUDGETS =================
router.get('/budgets', async (req, res) => {
  const userId = req.user!.id;
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : getCurrentMonthKey();
  const prevMonth = getPreviousMonthKey(month);

  const budgets = (await findMany('budgets', { user_id: userId, month })).sort(
    (a, b) =>
      Number(a.category !== 'Overall') - Number(b.category !== 'Overall') ||
      String(a.category).localeCompare(String(b.category))
  ) as Array<{
    id: string;
    month: string;
    category: string;
    limit_paise: number;
    alert_threshold_pct: number;
    updated_at: string;
  }>;

  const allTx = await loadUserTransactions(userId);
  const actualRows = expenseByCategory(allTx, month).map((r) => ({
    category: r.category,
    spent_paise: r.total_paise,
  }));
  const prevActualRows = expenseByCategory(allTx, prevMonth).map((r) => ({
    category: r.category,
    spent_paise: r.total_paise,
  }));

  const totalSpent = actualRows.reduce((s, r) => s + r.spent_paise, 0);
  const totalPrevSpent = prevActualRows.reduce((s, r) => s + r.spent_paise, 0);
  const spentMap = new Map(actualRows.map((r) => [r.category, r.spent_paise]));
  const prevMap = new Map(prevActualRows.map((r) => [r.category, r.spent_paise]));

  res.json({
    month,
    previousMonth: prevMonth,
    totalSpentPaise: totalSpent,
    totalPreviousMonthSpentPaise: totalPrevSpent,
    budgets: budgets.map((b) => {
      const actualPaise = b.category === 'Overall' ? totalSpent : spentMap.get(b.category) || 0;
      const previousActualPaise =
        b.category === 'Overall' ? totalPrevSpent : prevMap.get(b.category) || 0;
      const remainingPaise = b.limit_paise - actualPaise;
      const utilizationPct = Math.round((actualPaise / b.limit_paise) * 1000) / 10;
      return {
        id: b.id,
        month: b.month,
        category: b.category,
        limitPaise: b.limit_paise,
        actualPaise,
        previousActualPaise,
        remainingPaise,
        utilizationPct,
        alertThresholdPct: b.alert_threshold_pct,
        status:
          utilizationPct >= 100
            ? 'exceeded'
            : utilizationPct >= b.alert_threshold_pct
              ? 'warning'
              : 'healthy',
      };
    }),
  });
});

router.post('/budgets', async (req, res) => {
  const schema = z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    category: z.string().trim().min(1).max(60),
    limitInr: z.number().positive().max(100000000),
    alertThresholdPct: z.number().int().min(50).max(100).default(80),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid budget settings.' });
    return;
  }

  const d = parsed.data;
  const limitPaise = inrToPaise(d.limitInr);
  const id = generateId();

  await col('budgets').updateOne(
    { user_id: req.user!.id, month: d.month, category: d.category },
    {
      $set: {
        limit_paise: limitPaise,
        alert_threshold_pct: d.alertThresholdPct,
        updated_at: nowStr(),
      },
      $setOnInsert: {
        id,
        user_id: req.user!.id,
        month: d.month,
        category: d.category,
        created_at: nowStr(),
      },
    },
    { upsert: true }
  );

  res.status(201).json({ ok: true });
});

router.delete('/budgets/:id', async (req, res) => {
  await deleteOne('budgets', { id: String(req.params.id), user_id: req.user!.id });
  res.json({ ok: true });
});

// ================= STUDENT FINANCIAL PLANNER =================
router.get('/planner', async (req, res) => {
  const userId = req.user!.id;
  const month = getCurrentMonthKey();

  const items = (await findMany('planner_items', { user_id: userId })).sort(
    (a, b) =>
      String(a.expense_kind).localeCompare(String(b.expense_kind)) ||
      Number(b.expected_paise) - Number(a.expected_paise)
  );

  const actualByCategory = expenseByCategory(await loadUserTransactions(userId), month).map((r) => ({
    category: r.category,
    actual_paise: r.total_paise,
  }));

  const actualMap = new Map(actualByCategory.map((a) => [a.category, a.actual_paise]));

  res.json({
    month,
    items: items.map((i) => ({
      id: i.id,
      title: i.title,
      planPeriod: i.plan_period,
      expenseKind: i.expense_kind,
      category: i.category,
      expectedPaise: i.expected_paise,
      actualMonthCategoryPaise: actualMap.get(String(i.category)) || 0,
      dueDay: i.due_day,
      dueDate: i.due_date,
      isRecurring: Boolean(i.is_recurring),
      reminderEnabled: Boolean(i.reminder_enabled),
    })),
  });
});

router.post('/planner', async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(100),
    planPeriod: z.enum(['monthly', 'semester']),
    expenseKind: z.enum(['income', 'fixed', 'variable']),
    category: z.string().trim().min(1).max(60),
    expectedInr: z.number().min(0).max(100000000),
    dueDay: z.number().int().min(1).max(31).nullable().optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    isRecurring: z.boolean().default(true),
    reminderEnabled: z.boolean().default(true),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid student plan entry.' });
    return;
  }
  const d = parsed.data;
  const id = generateId();
  await insertOne('planner_items', {
    id,
    user_id: req.user!.id,
    title: d.title,
    plan_period: d.planPeriod,
    expense_kind: d.expenseKind,
    category: d.category,
    expected_paise: inrToPaise(d.expectedInr),
    due_day: d.dueDay ?? null,
    due_date: d.dueDate ?? null,
    is_recurring: d.isRecurring ? 1 : 0,
    reminder_enabled: d.reminderEnabled ? 1 : 0,
  });
  res.status(201).json({ id });
});

router.delete('/planner/:id', async (req, res) => {
  await deleteOne('planner_items', { id: String(req.params.id), user_id: req.user!.id });
  res.json({ ok: true });
});

// ================= SAVINGS GOALS & CONTRIBUTION LEDGER =================
router.get('/goals', async (req, res) => {
  const userId = req.user!.id;
  const month = getCurrentMonthKey();

  const monthIncomeRow = {
    inc: totalsForMonth(await loadUserTransactions(userId), month).income_paise,
  };

  const goals = (await findMany('savings_goals', { user_id: userId }, { sort: { target_date: 1 } })) as Array<{
    id: string;
    name: string;
    category: string;
    target_paise: number;
    target_date: string;
    created_at: string;
  }>;

  const contribsByGoal = new Map<string, Array<{ id: string; amount_paise: number; note: string; contributed_at: string }>>();
  if (goals.length > 0) {
    const allContribs = await findMany(
      'savings_contributions',
      { user_id: userId, goal_id: { $in: goals.map((g) => g.id) } },
      { sort: { contributed_at: -1, _id: -1 } }
    );
    for (const c of allContribs) {
      const list = contribsByGoal.get(c.goal_id) ?? [];
      list.push(c as any);
      contribsByGoal.set(c.goal_id, list);
    }
  }
  const contribStmt = {
    all: (goalId: string) => (contribsByGoal.get(goalId) ?? []).slice(0, 30),
  };

  const now = new Date();
  const payload = goals.map((g) => {
    const contributions = contribStmt.all(g.id);
    const savedPaise = contributions.reduce((s, c) => s + c.amount_paise, 0);
    const remainingPaise = Math.max(0, g.target_paise - savedPaise);
    const targetDt = new Date(g.target_date + 'T00:00:00');
    const monthsLeft = Math.max(
      1,
      Math.ceil((targetDt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44))
    );
    const suggestedMonthlyPaise = Math.ceil(remainingPaise / monthsLeft);

    let warning: string | null = null;
    if (remainingPaise > 0 && targetDt.getTime() < now.getTime()) {
      warning = 'Target date has passed. Extend your target date or adjust your savings schedule.';
    } else if (
      remainingPaise > 0 &&
      monthIncomeRow.inc > 0 &&
      suggestedMonthlyPaise > monthIncomeRow.inc * 0.6
    ) {
      warning = `Required ₹${(suggestedMonthlyPaise / 100).toLocaleString('en-IN')}/month exceeds 60% of this month's recorded income. Consider extending the target date.`;
    }

    return {
      id: g.id,
      name: g.name,
      category: g.category,
      targetPaise: g.target_paise,
      savedPaise: Math.max(0, savedPaise),
      remainingPaise,
      progressPct:
        g.target_paise > 0
          ? Math.min(100, Math.round((Math.max(0, savedPaise) / g.target_paise) * 1000) / 10)
          : 0,
      targetDate: g.target_date,
      monthsLeft,
      suggestedMonthlyPaise,
      warning,
      contributions: contributions.map((c) => ({
        id: c.id,
        amountPaise: c.amount_paise,
        note: c.note,
        contributedAt: c.contributed_at,
      })),
    };
  });

  res.json({ goals: payload });
});

router.post('/goals', async (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    category: z.string().trim().min(1).max(60).default('Personal Purchase'),
    targetInr: z.number().positive().max(100000000),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    initialContributionInr: z.number().min(0).max(100000000).optional().default(0),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid savings goal details.' });
    return;
  }

  const d = parsed.data;
  const goalId = generateId();
  await insertOne('savings_goals', {
    id: goalId,
    user_id: req.user!.id,
    name: d.name,
    category: d.category,
    target_paise: inrToPaise(d.targetInr),
    target_date: d.targetDate,
  });

  if (d.initialContributionInr > 0) {
    await insertOne('savings_contributions', {
      goal_id: goalId,
      user_id: req.user!.id,
      amount_paise: inrToPaise(d.initialContributionInr),
      note: 'Initial contribution',
    });
  }

  res.status(201).json({ id: goalId });
});

// Contributions ledger: never silently mutate saved totals without recording a contribution/adjustment
router.post('/goals/:id/contributions', async (req, res) => {
  const schema = z.object({
    amountInr: z.number().refine((v) => v !== 0 && Math.abs(v) <= 100000000, 'Enter a non-zero amount.'),
    note: z.string().trim().max(160).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid contribution amount.' });
    return;
  }

  const goal = await findOne('savings_goals', { id: String(req.params.id), user_id: req.user!.id });

  if (!goal) {
    res.status(404).json({ error: 'Savings goal not found.' });
    return;
  }

  const amountPaise = inrToPaise(parsed.data.amountInr);
  const existingContribs = await findMany('savings_contributions', { goal_id: goal.id, user_id: req.user!.id });
  const currentRow = { saved: existingContribs.reduce((s, c) => s + c.amount_paise, 0) };

  if (currentRow.saved + amountPaise < 0) {
    res.status(400).json({ error: 'Withdrawal adjustment cannot reduce saved balance below ₹0.' });
    return;
  }

  await insertOne('savings_contributions', {
    goal_id: goal.id,
    user_id: req.user!.id,
    amount_paise: amountPaise,
    note: parsed.data.note || (amountPaise > 0 ? 'Contribution' : 'Withdrawal adjustment'),
  });

  const newTotal = currentRow.saved + amountPaise;
  if (newTotal >= goal.target_paise && currentRow.saved < goal.target_paise) {
    createNotification(
      req.user!.id,
      'savings_milestone',
      `Goal reached: ${goal.name}`,
      `Congratulations! You funded 100% of your ₹${(goal.target_paise / 100).toLocaleString('en-IN')} target.`
    );
  }

  res.status(201).json({ ok: true, savedPaise: newTotal });
});

router.delete('/goals/:id', async (req, res) => {
  await deleteGoalCascade({ id: String(req.params.id), user_id: req.user!.id });
  res.json({ ok: true });
});

// ================= CALCULATORS & DECISION SIMULATOR =================
router.post('/simulator/calculate', async (req, res) => {
  const schema = z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('simple_interest'),
      principalInr: z.number().positive(),
      annualRatePct: z.number().min(0).max(50),
      years: z.number().positive().max(50),
    }),
    z.object({
      kind: z.literal('compound_interest'),
      principalInr: z.number().positive(),
      annualRatePct: z.number().min(0).max(50),
      years: z.number().positive().max(50),
      compoundingPerYear: z.number().int().min(1).max(12).default(4),
    }),
    z.object({
      kind: z.literal('recurring_deposit'),
      monthlyDepositInr: z.number().positive(),
      annualRatePct: z.number().min(0).max(50),
      months: z.number().int().min(3).max(180),
    }),
    z.object({
      kind: z.literal('decision_scenario'),
      monthlySavingsInr: z.number().min(0).max(10000000),
      dailyExpenseCutInr: z.number().min(0).max(100000),
      targetAmountInr: z.number().positive().max(100000000),
      currentSavedInr: z.number().min(0).max(100000000),
      annualReturnPct: z.number().min(0).max(25),
    }),
  ]);

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid calculator inputs.' });
    return;
  }

  const d = parsed.data;
  if (d.kind === 'simple_interest') {
    res.json(calculateSimpleInterest(d.principalInr, d.annualRatePct, d.years));
  } else if (d.kind === 'compound_interest') {
    res.json(
      calculateCompoundInterest(d.principalInr, d.annualRatePct, d.years, d.compoundingPerYear)
    );
  } else if (d.kind === 'recurring_deposit') {
    res.json(calculateRecurringDeposit(d.monthlyDepositInr, d.annualRatePct, d.months));
  } else {
    res.json(simulateDecisionScenario(d));
  }
});

// ================= REPORTS & SAFE CSV EXPORT =================
router.get('/reports', async (req, res) => {
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : getCurrentMonthKey();

  const summary = await buildDashboardSummary(req.user!.id, month);
  const weekly = new Map<number, { week_num: number; income_paise: number; expense_paise: number }>();
  for (const t of await loadUserTransactions(req.user!.id)) {
    if (String(t.date).slice(0, 7) !== month) continue;
    const week = Math.floor((parseInt(String(t.date).slice(8, 10), 10) - 1) / 7) + 1;
    const cur = weekly.get(week) ?? { week_num: week, income_paise: 0, expense_paise: 0 };
    if (t.type === 'income') cur.income_paise += t.amount_paise;
    if (t.type === 'expense') cur.expense_paise += t.amount_paise;
    weekly.set(week, cur);
  }
  const weeklyRows = [...weekly.values()].sort((a, b) => a.week_num - b.week_num);

  res.json({
    ...summary,
    weeklyBreakdown: weeklyRows,
  });
});

router.get('/reports/export.csv', async (req, res) => {
  const userId = req.user!.id;
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : null;

  const rows = (
    await findMany(
      'transactions',
      month ? { user_id: userId, date: { $regex: `^${month}-` } } : { user_id: userId },
      { sort: { date: -1, _id: 1 } }
    )
  ) as Array<{
    date: string;
    type: string;
    category: string;
    payment_method: string;
    amount_paise: number;
    note: string;
  }>;

  const header = ['Date', 'Type', 'Category', 'Payment Method', 'Amount (INR)', 'Note']
    .map(sanitizeCsvCell)
    .join(',');

  const lines = rows.map((r) =>
    [
      r.date,
      r.type,
      r.category,
      r.payment_method,
      (r.amount_paise / 100).toFixed(2),
      r.note,
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  const csv = [header, ...lines].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="pennywise-report-${month || 'all'}.csv"`
  );
  res.send(csv);
});

// ================= NOTIFICATIONS =================
router.get('/notifications', async (req, res) => {
  const rows = await findMany(
    'notifications',
    { user_id: req.user!.id },
    { sort: { created_at: -1, _id: -1 }, limit: 30 }
  );

  res.json({
    notifications: rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      message: r.message,
      isRead: Boolean(r.is_read),
      createdAt: r.created_at,
    })),
  });
});

router.post('/notifications/mark-read', async (req, res) => {
  await updateMany('notifications', { user_id: req.user!.id }, { is_read: 1 });
  res.json({ ok: true });
});

// ================= FINANCIAL LEARNING PROGRESS =================
router.get('/learning/progress', async (req, res) => {
  const rows = (await findMany('learning_progress', { user_id: req.user!.id })).map((r) => ({
    topic_slug: r.topic_slug,
    completed: r.completed,
    quiz_score: r.quiz_score,
    quiz_total: r.quiz_total,
    completed_at: r.completed_at ?? null,
  }));
  res.json({ progress: rows });
});

router.post('/learning/progress', async (req, res) => {
  const schema = z.object({
    topicSlug: z.string().trim().min(2).max(80),
    completed: z.boolean(),
    quizScore: z.number().int().min(0).max(20).optional().default(0),
    quizTotal: z.number().int().min(0).max(20).optional().default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid learning progress payload.' });
    return;
  }

  const d = parsed.data;
  await col('learning_progress').updateOne(
    { user_id: req.user!.id, topic_slug: d.topicSlug },
    {
      $set: {
        completed: d.completed ? 1 : 0,
        quiz_score: d.quizScore,
        quiz_total: d.quizTotal,
        completed_at: nowStr(),
      },
      $setOnInsert: { id: generateId(), user_id: req.user!.id, topic_slug: d.topicSlug },
    },
    { upsert: true }
  );

  res.json({ ok: true });
});

export default router;
