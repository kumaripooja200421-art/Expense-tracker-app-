export type CurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP';

export type TransactionType = 'expense' | 'income' | 'investment';

export type VerdictType =
  | 'Good Purchase'
  | 'Essential Cost'
  | 'Pause & Review'
  | 'Money Spent';

export type PaymentMethod = 'Card' | 'UPI / Bank' | 'Cash' | 'Auto-pay';

export type NavSection =
  | 'overview'
  | 'expenses'
  | 'advisor'
  | 'investments'
  | 'budgets';

export const EXPENSE_CATEGORIES = [
  'Groceries',
  'Dining & Coffee',
  'Housing & Utilities',
  'Transport',
  'Shopping',
  'Subscriptions',
  'Health & Fitness',
  'Learning & Tools',
  'Entertainment',
  'Travel',
] as const;

export const INVESTMENT_CATEGORIES = [
  'Index Funds',
  'Emergency Fund',
  'Retirement',
  'Fixed Deposit / Bonds',
  'Skills & Career',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Dividends / Interest',
  'Other Income',
] as const;

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  note?: string;
  verdict?: VerdictType;
  feedbackNote?: string;
  createdAt: number;
}

export interface PurchaseEvaluationMetrics {
  annualImpact: number;
  fiveYearOpportunityCost: number;
  tenYearOpportunityCost: number;
  percentOfIncome: number;
  percentOfSurplus: number | null;
  costPerUse: number;
}

export interface PurchaseEvaluation {
  id: string;
  item: string;
  amount: number;
  category: string;
  frequency: 'One-time' | 'Daily' | 'Weekly' | 'Monthly';
  usagePerYear: number;
  motivation?: string;
  verdict: VerdictType;
  allocationTag: 'Build Value' | 'Necessity' | 'Trim' | 'Avoid';
  headline: string;
  reasoning: string;
  betterAlternative: string;
  investmentIdea: string;
  waitingRuleDays: number;
  metrics: PurchaseEvaluationMetrics;
  decision?: 'bought' | 'skipped' | 'watching';
  createdAt: number;
}

export interface InvestRecommendation {
  title: string;
  bucket: string;
  suggestedMonthlyAmount: number;
  priority: 'High' | 'Medium' | 'Growth';
  rationale: string;
}

export interface SpendLeak {
  area: string;
  estimatedMonthlyLeak: number;
  reason: string;
  practicalSwap: string;
}

export interface GoodPurchaseHighlight {
  item: string;
  whyGood: string;
}

export interface ExpenseFeedbackReport {
  headline: string;
  overallAssessment: string;
  whereToInvest: InvestRecommendation[];
  whereNotToSpend: SpendLeak[];
  goodPurchases: GoodPurchaseHighlight[];
  nextWeekAction: string;
  generatedAt: number;
  monthKey: string;
}

export interface InvestmentPlanItem {
  id: string;
  name: string;
  bucket: string;
  monthlyAmount: number;
  currentBalance: number;
  targetBalance: number;
  annualReturnPct: number;
}

export interface BudgetSettings {
  currency: CurrencyCode;
  monthlyIncomeTarget: number;
  savingsTargetPct: number;
  categoryBudgets: Record<string, number>;
}

export interface LedgerState {
  transactions: Transaction[];
  evaluations: PurchaseEvaluation[];
  investmentPlans: InvestmentPlanItem[];
  budgets: BudgetSettings;
  lastFeedback: ExpenseFeedbackReport | null;
}
