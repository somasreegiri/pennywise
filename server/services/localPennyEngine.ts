/**
 * Penny Lite — a deterministic, on-server answer engine.
 *
 * It answers from exactly the same verified data Gemini would see (the user's own
 * ledger summary + the approved Banking Hub catalog), so Penny AI keeps working when
 * no GEMINI_API_KEY is set or when the upstream model is unavailable.
 * It never invents figures: every number it prints comes from the context it is given
 * or from a number the student typed in their own question.
 */
import { findMany } from '../db/database.ts';
import { attachBanks, PUBLISHED_APPROVED, pick } from '../db/bankingQueries.ts';

export interface LocalStructuredReply {
  shortAnswer: string;
  observations: string[];
  supportingFigures: Array<{ label: string; value: string }>;
  suggestedActions: string[];
  assumptions: string[];
  limitations: string;
  sources: string[];
  engine?: 'gemini' | 'local';
}

// Minimal shape of the context built in pennyAiService.getAuthorizedFinancialContext
export interface LocalFinancialContext {
  month: string;
  dataCoverage: { status: 'none' | 'limited' | 'adequate'; recordedDays: number; message: string };
  monthlyIncomeInr: number;
  monthlyExpensesInr: number;
  remainingBalanceInr: number;
  savingsRatePct: number | null;
  previousMonthExpensesInr: number;
  expenseChangePct: number | null;
  categorySpending: Array<{ category: string; spentInr: number; sharePct: number; transactions: number }>;
  budgets: Array<{ category: string; limitInr: number; alertThresholdPct: number }>;
  budgetAlerts: Array<{ category: string; utilizationPct: number; thresholdPct: number; status: 'warning' | 'exceeded' }>;
  savingsGoals: Array<{
    name: string;
    targetInr: number;
    savedInr: number;
    progressPct: number;
    targetDate: string;
    suggestedMonthlyInr: number;
    isUnrealistic: boolean;
  }>;
  financialHealthIndicator: { available: boolean; score: number | null; label: string; reasonIfUnavailable?: string };
}

const inr = (n: number) =>
  `${n < 0 ? '-' : ''}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.abs(Math.round(n)))}`;

const EDU_DISCLAIMER = 'Educational guidance only — Penny is not a licensed financial adviser.';

type Intent =
  | 'greeting'
  | 'spending'
  | 'budget'
  | 'save_more'
  | 'goals'
  | 'bank'
  | 'health'
  | 'projection'
  | 'overview';

function detectIntent(q: string): Intent {
  const has = (...w: string[]) => w.some((x) => q.includes(x));
  if (/^\s*(hi|hello|hey|yo|hii+|namaste)\b/.test(q) || has('what can you do', 'help me', 'who are you')) return 'greeting';
  if (has('sip', 'invest', 'compound', 'if i save', 'per month for', 'a month for', 'monthly for', 'after 3 year', 'after 5 year'))
    return 'projection';
  if (has('sbi', 'hdfc', 'icici', 'pnb', 'punjab national', 'axis', 'bank', 'account', 'loan', 'debit card', 'credit card', 'zero balance', 'fixed deposit', ' fd', ' rd'))
    return 'bank';
  if (has('budget', 'limit', 'exceed', 'overspend', 'safe to spend', 'safely')) return 'budget';
  if (has('goal', 'target', 'emergency fund', 'laptop', 'trip')) return 'goals';
  if (has('health', 'score', 'how am i doing', 'how am i')) return 'health';
  if (has('save more', 'save ₹', 'saving', 'cut', 'reduce', 'cheaper')) return 'save_more';
  if (has('spend', 'spent', 'expense', 'where', 'category', 'most', 'biggest')) return 'spending';
  return 'overview';
}

function coverageNote(ctx: LocalFinancialContext): string {
  if (ctx.dataCoverage.status === 'none')
    return 'You have not recorded any transactions this month yet, so I can’t say much about your spending.';
  if (ctx.dataCoverage.status === 'limited')
    return `Only ${ctx.dataCoverage.recordedDays} day(s) of data are recorded this month, so these numbers may not show your full pattern.`;
  return 'Based on the transactions you have recorded this month.';
}

function parseAmount(raw: string): number | null {
  const m = raw.match(/(?:₹|rs\.?\s*|inr\s*)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakh|lac)?/i);
  if (!m) return null;
  let n = Number(m[1].replace(/,/g, ''));
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'k' || unit === 'thousand') n *= 1000;
  if (unit === 'lakh' || unit === 'lac') n *= 100000;
  return Number.isFinite(n) && n >= 100 ? n : null;
}

function pickBankFilters(q: string): string[] {
  const map: Array<[string, string[]]> = [
    ['State Bank of India', ['sbi', 'state bank']],
    ['HDFC Bank', ['hdfc']],
    ['ICICI Bank', ['icici']],
    ['Punjab National Bank', ['pnb', 'punjab national']],
    ['Axis Bank', ['axis']],
  ];
  return map.filter(([, keys]) => keys.some((k) => q.includes(k))).map(([name]) => name);
}

const BANK_ROW_FIELDS = [
  'id', 'bank_name', 'short_code', 'name', 'category', 'variant',
  'minimum_balance_or_deposit', 'zero_balance_available', 'interest_rate',
  'fees_and_charges', 'student_benefits_summary', 'official_source_url',
  'last_verified_date', 'verification_status',
];

async function bankRows(q: string, contextProductIds: string[]) {
  if (contextProductIds.length > 0) {
    const ids = contextProductIds.slice(0, 4);
    const products = await findMany('banking_products', { ...PUBLISHED_APPROVED, id: { $in: ids } });
    return (await attachBanks(products)).map((r) => pick(r, BANK_ROW_FIELDS));
  }

  const banks = pickBankFilters(q);
  const wantsLoan = /loan/.test(q);
  const wantsCard = /card/.test(q);
  const wantsDeposit = /\bfd\b|\brd\b|deposit/.test(q);
  const category = wantsLoan
    ? 'Loans & Education Loans'
    : wantsCard
      ? 'Debit & Credit Cards'
      : wantsDeposit
        ? 'Deposits & Savings Schemes'
        : 'Savings Accounts';

  const products = await findMany('banking_products', { ...PUBLISHED_APPROVED, category });
  let rows = await attachBanks(products);
  if (banks.length > 0) rows = rows.filter((r) => banks.includes(r.bank_name));
  rows.sort(
    (a, b) =>
      Number(b.zero_balance_available) - Number(a.zero_balance_available) ||
      String(a.bank_name).localeCompare(String(b.bank_name))
  );
  return rows.slice(0, 6).map((r) => pick(r, BANK_ROW_FIELDS)) as Array<Record<string, unknown>>;
}

export async function generateLocalPennyReply(params: {
  message: string;
  ctx: LocalFinancialContext;
  contextProductIds: string[];
  upstreamNote?: string;
}): Promise<LocalStructuredReply> {
  const { ctx, contextProductIds } = params;
  const q = ` ${params.message.toLowerCase()} `;
  const intent = detectIntent(q);
  const top = ctx.categorySpending[0];
  const noData = ctx.dataCoverage.status === 'none';

  const reply: LocalStructuredReply = {
    shortAnswer: '',
    observations: [],
    supportingFigures: [],
    suggestedActions: [],
    assumptions: [coverageNote(ctx)],
    limitations: `${EDU_DISCLAIMER}${params.upstreamNote ? ' ' + params.upstreamNote : ''}`,
    sources: ['PennyWise Personal Ledger'],
    engine: 'local',
  };

  switch (intent) {
    case 'greeting': {
      reply.shortAnswer =
        'Hi, I’m Penny! 🤖 I can look at your spending, budgets and goals, compare SBI/HDFC/ICICI/PNB/Axis student products, and run quick savings what-ifs. Try “Where am I spending most?”';
      reply.suggestedActions = [
        'Ask “Where am I spending most this month?”',
        'Ask “Am I over any budget?”',
        'Ask “Compare SBI and HDFC savings accounts”',
      ];
      reply.sources = ['PennyWise'];
      break;
    }

    case 'spending': {
      if (noData || !top) {
        reply.shortAnswer =
          'I don’t see any expenses recorded this month yet. Add a few in Money and I’ll show you exactly where your rupees go.';
        reply.suggestedActions = ['Open Money and record your first expense'];
        break;
      }
      reply.shortAnswer = `Your biggest spending category this month is ${top.category} at ${inr(top.spentInr)} (${Math.round(top.sharePct)}% of your ${inr(ctx.monthlyExpensesInr)} total).`;
      reply.supportingFigures = [
        { label: 'Total spent', value: inr(ctx.monthlyExpensesInr) },
        { label: top.category, value: inr(top.spentInr) },
        ...(ctx.categorySpending[1]
          ? [{ label: ctx.categorySpending[1].category, value: inr(ctx.categorySpending[1].spentInr) }]
          : []),
        ...(ctx.expenseChangePct !== null
          ? [{ label: 'vs last month', value: `${ctx.expenseChangePct > 0 ? '+' : ''}${Math.round(ctx.expenseChangePct)}%` }]
          : []),
      ];
      reply.observations = ctx.categorySpending
        .slice(0, 4)
        .map((c) => `${c.category}: ${inr(c.spentInr)} across ${c.transactions} transaction(s).`);
      reply.suggestedActions = [
        `Set a monthly budget for ${top.category} in Money → Budgets`,
        'Review the largest transactions in that category for anything avoidable',
      ];
      break;
    }

    case 'budget': {
      if (ctx.budgets.length === 0) {
        reply.shortAnswer = 'You haven’t set any budgets for this month yet, so there’s nothing to exceed — a good first step is to set one.';
        reply.suggestedActions = ['Open Money → Budgets and set a limit for your top category'];
        break;
      }
      const exceeded = ctx.budgetAlerts.filter((a) => a.status === 'exceeded');
      const warning = ctx.budgetAlerts.filter((a) => a.status === 'warning');
      if (exceeded.length > 0) {
        reply.shortAnswer = `You’ve gone over budget in ${exceeded.map((a) => a.category).join(', ')}. ${warning.length ? `${warning.map((a) => a.category).join(', ')} is close to its limit.` : ''}`.trim();
      } else if (warning.length > 0) {
        reply.shortAnswer = `No budget is exceeded yet, but ${warning.map((a) => a.category).join(', ')} is approaching its alert level.`;
      } else {
        reply.shortAnswer = 'Good news — none of your budgets are exceeded or near their alert level right now.';
      }
      reply.supportingFigures = ctx.budgets.slice(0, 5).map((b) => {
        const spent = ctx.categorySpending.find((c) => c.category === b.category)?.spentInr ?? 0;
        return { label: b.category, value: `${inr(spent)} of ${inr(b.limitInr)}` };
      });
      reply.observations = ctx.budgetAlerts.map(
        (a) => `${a.category} is at ${Math.round(a.utilizationPct)}% of its budget (${a.status}).`
      );
      reply.suggestedActions = ['Check Money → Budgets for the remaining room in each category'];
      reply.sources = ['PennyWise Budget Planner', 'PennyWise Personal Ledger'];
      break;
    }

    case 'save_more': {
      const target = parseAmount(params.message) ?? 1000;
      if (noData || !top) {
        reply.shortAnswer = 'Record a few expenses first and I can point to specific places to save. Until then, a simple habit: move money to savings on the day you receive it.';
        reply.suggestedActions = ['Record this month’s expenses in Money', 'Create a savings goal and set a monthly amount'];
        break;
      }
      const trimPct = top.spentInr > 0 ? Math.min(100, Math.round((target / top.spentInr) * 100)) : 0;
      reply.shortAnswer = `To free up ${inr(target)} a month, ${top.category} is the best place to look — it’s your largest category at ${inr(top.spentInr)}. Trimming it by about ${trimPct}% would do it.`;
      reply.supportingFigures = [
        { label: 'Savings target', value: `${inr(target)}/mo` },
        { label: `${top.category} spend`, value: inr(top.spentInr) },
        { label: 'Needed cut', value: `${trimPct}%` },
        ...(ctx.savingsRatePct !== null ? [{ label: 'Current savings rate', value: `${Math.round(ctx.savingsRatePct)}%` }] : []),
      ];
      reply.assumptions.push('Assumes this month’s pattern is typical of a normal month.');
      reply.suggestedActions = [
        `Set a ${top.category} budget about ${inr(Math.max(0, top.spentInr - target))}`,
        'Turn the saved amount into a recurring contribution to a goal',
      ];
      break;
    }

    case 'goals': {
      if (ctx.savingsGoals.length === 0) {
        reply.shortAnswer = 'You don’t have a savings goal yet. Pick something specific (a laptop, an emergency fund) and a date — I’ll help you work out the monthly amount.';
        reply.suggestedActions = ['Open Money → Goals and create your first goal'];
        break;
      }
      const g = [...ctx.savingsGoals].sort((a, b) => b.progressPct - a.progressPct)[0];
      reply.shortAnswer = `Your closest goal is “${g.name}” — ${Math.round(g.progressPct)}% done (${inr(g.savedInr)} of ${inr(g.targetInr)}). To hit ${g.targetDate}, set aside about ${inr(g.suggestedMonthlyInr)} a month.`;
      reply.supportingFigures = ctx.savingsGoals.slice(0, 5).map((x) => ({
        label: x.name,
        value: `${Math.round(x.progressPct)}% · ${inr(x.savedInr)}/${inr(x.targetInr)}`,
      }));
      reply.observations = ctx.savingsGoals
        .filter((x) => x.isUnrealistic)
        .map((x) => `“${x.name}” looks tight for its date — consider extending the deadline.`);
      reply.suggestedActions = ['Add a contribution in Money → Goals'];
      reply.sources = ['PennyWise Savings Goals'];
      break;
    }

    case 'health': {
      const h = ctx.financialHealthIndicator;
      if (!h.available || h.score === null) {
        reply.shortAnswer = `I can’t give a health score yet. ${h.reasonIfUnavailable || 'Record more of your income and expenses first.'}`;
        reply.suggestedActions = ['Record a week of income and expenses, then check again'];
      } else {
        reply.shortAnswer = `Your PennyWise health score is ${h.score}/100 (${h.label}).`;
        reply.supportingFigures = [{ label: 'Health score', value: `${h.score}/100` }];
        reply.suggestedActions = ['Open Home → More insights to see what drives the score'];
      }
      reply.assumptions.push('The score is a simple educational indicator, not a credit score.');
      break;
    }

    case 'projection': {
      const monthly = parseAmount(params.message) ?? Math.max(500, Math.round(Math.max(0, ctx.remainingBalanceInr) / 2 / 500) * 500);
      const yearsMatch = params.message.match(/(\d+)\s*(?:years?|yrs?|y)\b/i);
      const years = Math.min(30, Math.max(1, yearsMatch ? Number(yearsMatch[1]) : 3));
      const annualRate = 0.08;
      const r = annualRate / 12;
      const n = years * 12;
      const fv = monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
      const invested = monthly * n;
      reply.shortAnswer = `Saving ${inr(monthly)} a month for ${years} year(s) at an assumed ${Math.round(annualRate * 100)}% a year would grow to roughly ${inr(fv)} — of which ${inr(invested)} is your own money.`;
      reply.supportingFigures = [
        { label: 'Monthly saving', value: inr(monthly) },
        { label: 'Years', value: String(years) },
        { label: 'You put in', value: inr(invested) },
        { label: 'Estimated growth', value: inr(fv - invested) },
        { label: 'Estimated total', value: inr(fv) },
      ];
      reply.assumptions = [
        'Assumes a constant 8% annual return, compounded monthly, deposits at the start of each month.',
        'Real returns vary — market-linked options can lose value.',
      ];
      reply.suggestedActions = ['Try different amounts in Learn → Simulator'];
      reply.sources = ['User-stated inputs', 'PennyWise Simulator'];
      break;
    }

    case 'bank': {
      const rows = await bankRows(q, contextProductIds);
      if (rows.length === 0) {
        reply.shortAnswer = 'I couldn’t find a matching product in the verified Banking Hub catalog. Browse Banks to see everything that’s listed.';
        reply.suggestedActions = ['Open Banks and filter by bank or category'];
        reply.sources = ['PennyWise Banking Hub'];
        break;
      }
      const zero = rows.filter((r) => Number(r.zero_balance_available) === 1);
      reply.shortAnswer = `I found ${rows.length} verified product(s) in the Banking Hub${zero.length ? `; ${zero.length} offer zero-balance options` : ''}. Compare them below, and always confirm current terms on the bank’s official site.`;
      reply.supportingFigures = rows.slice(0, 5).map((r) => ({
        label: String(r.name).toLowerCase().startsWith(String(r.short_code).toLowerCase()) ? String(r.name) : `${r.short_code} ${r.name}`,
        value: String(r.minimum_balance_or_deposit || 'See official terms'),
      }));
      reply.observations = rows.slice(0, 4).map((r) => {
        const bits = [
          r.interest_rate ? `Rate: ${r.interest_rate}` : null,
          r.fees_and_charges ? `Fees: ${String(r.fees_and_charges).slice(0, 90)}` : null,
        ].filter(Boolean);
        const stale = r.verification_status !== 'Recently verified' ? ` ⚠ ${r.verification_status} — verify on the official site.` : '';
        return `${r.bank_name} – ${r.name}. ${bits.join(' · ')}${stale}`;
      });
      reply.suggestedActions = [
        'Open Banks to see full details and official links',
        'Never share PINs, OTPs or net-banking passwords with anyone',
      ];
      reply.assumptions = ['Figures come from the verified Banking Hub catalog and may change — check the bank’s website.'];
      reply.sources = ['PennyWise Banking Hub', ...rows.slice(0, 2).map((r) => String(r.official_source_url))];
      break;
    }

    default: {
      if (noData) {
        reply.shortAnswer = 'Welcome! I don’t have any transactions for this month yet. Add your allowance and a few expenses in Money and I’ll start giving you real insights.';
        reply.suggestedActions = ['Record your monthly allowance or income', 'Add today’s expenses'];
        break;
      }
      reply.shortAnswer = `This month you’ve earned ${inr(ctx.monthlyIncomeInr)} and spent ${inr(ctx.monthlyExpensesInr)}, leaving ${inr(ctx.remainingBalanceInr)}.${top ? ` Most of it went to ${top.category}.` : ''}`;
      reply.supportingFigures = [
        { label: 'Income', value: inr(ctx.monthlyIncomeInr) },
        { label: 'Spent', value: inr(ctx.monthlyExpensesInr) },
        { label: 'Left', value: inr(ctx.remainingBalanceInr) },
        ...(ctx.savingsRatePct !== null ? [{ label: 'Savings rate', value: `${Math.round(ctx.savingsRatePct)}%` }] : []),
      ];
      reply.suggestedActions = ['Ask “Where am I spending most?”', 'Set a budget for your top category'];
    }
  }

  return reply;
}

/** Short, friendly one-liner for the robot's speech bubble. Pure and cheap — no LLM involved. */
export function buildPennyTip(ctx: LocalFinancialContext): {
  tip: string;
  mood: 'happy' | 'worried' | 'curious' | 'celebrate';
  prompt: string;
} {
  const exceeded = ctx.budgetAlerts.find((a) => a.status === 'exceeded');
  if (exceeded) {
    return {
      tip: `Oops — ${exceeded.category} is over budget this month. Want to see how to get back on track?`,
      mood: 'worried',
      prompt: 'Am I exceeding any of my budgets and how much can I spend safely?',
    };
  }
  if (ctx.dataCoverage.status === 'none') {
    return {
      tip: 'Hi! Add your first expense and I’ll start finding patterns for you.',
      mood: 'curious',
      prompt: 'What can you help me with?',
    };
  }
  const done = ctx.savingsGoals.find((g) => g.progressPct >= 100);
  if (done) {
    return { tip: `You reached your “${done.name}” goal! 🎉`, mood: 'celebrate', prompt: 'How are my savings goals going?' };
  }
  const warn = ctx.budgetAlerts.find((a) => a.status === 'warning');
  if (warn) {
    return {
      tip: `Heads up: ${warn.category} is at ${Math.round(warn.utilizationPct)}% of its budget.`,
      mood: 'worried',
      prompt: 'Am I exceeding any of my budgets and how much can I spend safely?',
    };
  }
  if (ctx.expenseChangePct !== null && ctx.expenseChangePct <= -10) {
    return {
      tip: `Nice! You’re spending ${Math.abs(Math.round(ctx.expenseChangePct))}% less than last month.`,
      mood: 'celebrate',
      prompt: 'How can I save more every month based on my recorded expenses?',
    };
  }
  const top = ctx.categorySpending[0];
  if (top) {
    return {
      tip: `${top.category} is your biggest spend so far (${inr(top.spentInr)}). Curious where else it goes?`,
      mood: 'happy',
      prompt: 'Where am I spending most of my money this month?',
    };
  }
  return { tip: 'Ask me anything about your money!', mood: 'happy', prompt: 'What can you help me with?' };
}
