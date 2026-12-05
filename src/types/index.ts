export type UserRole = 'user' | 'banking_reviewer' | 'super_admin';

export interface UserPreferences {
  userType: 'student' | 'recent_graduate' | 'working_professional';
  livingSituation: 'hostel' | 'pg' | 'home' | 'rented_flat';
  monthlyIncomeRange: string;
  budgetPeriod: 'monthly' | 'semester';
  primaryGoals: string[];
  currency: string;
  notifyBudgetAlerts: boolean;
  notifySavingsMilestones: boolean;
  notifyUpcomingPayments: boolean;
  notifySecurityEvents: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified: boolean;
  mfaEnabled: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  canClaimFirstAdmin?: boolean;
  hasEnvAdminSecret?: boolean;
  preferences: UserPreferences | null;
}

export interface TransactionRecord {
  id: string;
  type: 'income' | 'expense';
  amountPaise: number;
  category: string;
  paymentMethod: string;
  date: string;
  note: string;
  isRecurring: boolean;
  recurrenceInterval?: 'weekly' | 'monthly' | 'semester' | null;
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
  categorySpending: Array<{
    category: string;
    totalPaise: number;
    count: number;
    sharePct: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    incomePaise: number;
    expensePaise: number;
    savingsPaise: number;
  }>;
  budgetSummary: {
    overallLimitPaise: number | null;
    totalAllocatedPaise: number;
    spentPaise: number;
    utilizationPct: number | null;
    alerts: Array<{
      category: string;
      utilizationPct: number;
      thresholdPct: number;
      status: 'warning' | 'exceeded';
    }>;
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
  insights: Array<{
    title: string;
    detail: string;
    basis: 'recorded_data' | 'budget_tracking' | 'savings_plan';
  }>;
  recentTransactions: TransactionRecord[];
}

export interface BankRecord {
  id: string;
  slug: string;
  name: string;
  short_code: string;
  classification: 'Public Sector' | 'Private Sector';
  description: string;
  official_website: string;
  accent_color: string;
  verification_status: string;
  product_count?: number;
  zero_balance_count?: number;
}

export interface BankingProduct {
  id: string;
  bank_id: string;
  bank_name: string;
  bank_short_code: string;
  bank_classification: string;
  bank_website: string;
  name: string;
  category: string;
  variant: string;
  description: string;
  eligibility: string | null;
  minimum_balance_or_deposit: string | null;
  zero_balance_available: number;
  interest_rate: string | null;
  fees_and_charges: string | null;
  debit_card_conditions: string | null;
  applicable_conditions: string | null;
  student_benefits_summary: string | null;
  effective_date: string | null;
  official_source_url: string;
  source_document_label: string | null;
  last_verified_date: string;
  next_review_date: string;
  verification_status: 'Recently verified' | 'Review due' | 'Outdated' | 'Unverified';
  is_published: number;
  version: number;
  updated_by?: string;
  approved_by?: string;
}

export interface StructuredAiReply {
  shortAnswer: string;
  observations: string[];
  supportingFigures: Array<{ label: string; value: string }>;
  suggestedActions: string[];
  assumptions: string[];
  limitations: string;
  sources: string[];
  engine?: 'gemini' | 'local';
}

export interface PennyTip {
  tip: string;
  mood: 'happy' | 'worried' | 'curious' | 'celebrate';
  prompt: string;
}

export interface AiConversation {
  id: string;
  title: string;
  contextProductIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  structured: StructuredAiReply | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export type WorkspaceTab =
  | 'dashboard'
  | 'money'
  | 'budgets'
  | 'planner'
  | 'goals'
  | 'banking'
  | 'simulator'
  | 'learning'
  | 'penny-ai'
  | 'reports'
  | 'profile'
  | 'admin';
