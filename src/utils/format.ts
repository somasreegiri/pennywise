export function formatInrFromPaise(paise: number, showSign = false): string {
  const isNeg = paise < 0;
  const absInr = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: absInr % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(absInr);

  if (isNeg) return `-₹${formatted}`;
  if (showSign && paise > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
}

export function formatInr(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return isNeg ? `-₹${formatted}` : `₹${formatted}`;
}

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
  });
}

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

export const PAYMENT_METHODS = [
  'UPI',
  'Debit Card',
  'Cash',
  'Net Banking',
  'Credit Card',
  'Other',
] as const;

export const BANKING_CATEGORIES = [
  'All',
  'Savings Accounts',
  'Debit & Credit Cards',
  'Loans & Education Loans',
  'Deposits & Savings Schemes',
  'Digital Banking',
  'Student Benefits',
] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  Food: '#00A862',
  Transportation: '#17352B',
  Education: '#D97706',
  Accommodation: '#0D211B',
  Shopping: '#0284C7',
  Entertainment: '#4E665D',
  Healthcare: '#00C875',
  'Personal Care': '#008A50',
  'Mobile and Internet': '#334155',
  Other: '#6B7F77',
};
