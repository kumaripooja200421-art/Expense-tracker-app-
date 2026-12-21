/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Scale,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  BudgetSettings,
  ExpenseFeedbackReport,
  InvestmentPlanItem,
  NavSection,
  PurchaseEvaluation,
  Transaction,
  VerdictType,
} from './types';
import { CURRENT_DEFAULT_MONTH, createSeedState } from './data/seed';
import { getMonthLabel } from './lib/format';
import { auth, signOutUser } from './lib/firebase';
import {
  createEvaluation,
  loadUserLedgerData,
  removeEvaluation,
  removeInvestmentPlan,
  removeTransaction,
  saveBudgetSettings,
  saveFeedbackReport,
  seedSampleDataForUser,
  updateEvaluationDecision,
  upsertInvestmentPlan,
  upsertTransaction,
} from './lib/firestoreStore';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { ExpensesView } from './components/ExpensesView';
import { AdvisorView } from './components/AdvisorView';
import { InvestmentsView } from './components/InvestmentsView';
import { BudgetsView } from './components/BudgetsView';
import { TransactionModal } from './components/TransactionModal';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: BookOpen },
  { id: 'advisor', label: 'Purchase Advisor', icon: Scale },
  { id: 'investments', label: 'Investments', icon: BarChart3 },
  { id: 'budgets', label: 'Budgets', icon: SlidersHorizontal },
];

function Workspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [monthKey, setMonthKey] = useState<string>(CURRENT_DEFAULT_MONTH);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [evaluations, setEvaluations] = useState<PurchaseEvaluation[]>([]);
  const [investmentPlans, setInvestmentPlans] = useState<InvestmentPlanItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetSettings>(() => createSeedState().budgets);
  const [feedbackReports, setFeedbackReports] = useState<Record<string, ExpenseFeedbackReport>>({});

  const [expensesFilter, setExpensesFilter] = useState<{
    category?: string;
    verdict?: VerdictType | 'All';
  }>({});

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const refreshFromFirestore = useCallback(async (uid: string) => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const data = await loadUserLedgerData(uid);
      setBudgets(data.budgets);
      setTransactions(data.transactions);
      setEvaluations(data.evaluations);
      setInvestmentPlans(data.investmentPlans);
      setFeedbackReports(data.feedbackReports);
    } catch (err) {
      let msg = 'Could not load your saved records.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          if (parsed?.error) msg = parsed.error;
        } catch {
          msg = err.message;
        }
      }
      setLoadError(msg);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void refreshFromFirestore(nextUser.uid);
      } else {
        setTransactions([]);
        setEvaluations([]);
        setInvestmentPlans([]);
        setFeedbackReports({});
        setBudgets(createSeedState().budgets);
      }
    });
    return unsubscribe;
  }, [refreshFromFirestore]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(monthKey)),
    [transactions, monthKey]
  );

  const currentFeedback = feedbackReports[monthKey] ?? null;

  const handleNavigate = (
    next: NavSection,
    filter?: { category?: string; verdict?: VerdictType | 'All' }
  ) => {
    setSection(next);
    if (next === 'expenses') {
      setExpensesFilter(filter ?? {});
    }
    setMobileMenuOpen(false);
  };

  const extractErrorMessage = (err: unknown, fallback: string) => {
    if (err instanceof Error) {
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.error) return String(parsed.error);
      } catch {
        return err.message;
      }
    }
    return fallback;
  };

  const handleSaveTx = async (tx: Transaction) => {
    if (!user) return;
    setLoadError(null);
    const previous = transactions;
    const isNew = !transactions.some((existing) => existing.id === tx.id);
    setTransactions((prev) =>
      isNew ? [tx, ...prev] : prev.map((item) => (item.id === tx.id ? tx : item))
    );
    try {
      await upsertTransaction(user.uid, tx, isNew);
    } catch (err) {
      setTransactions(previous);
      setLoadError(extractErrorMessage(err, 'Could not save this entry.'));
      throw err;
    }
  };

  const handleDeleteTx = async (txId: string) => {
    if (!user) return;
    setLoadError(null);
    const previous = transactions;
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
    try {
      await removeTransaction(user.uid, txId);
    } catch (err) {
      setTransactions(previous);
      setLoadError(extractErrorMessage(err, 'Could not delete this entry.'));
    }
  };

  const handleClassifyTx = async (tx: Transaction) => {
    if (!user) return;
    const monthlyIncome =
      monthTransactions
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0) || budgets.monthlyIncomeTarget;

    const resp = await fetch('/api/expenses/classify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        type: tx.type,
        note: tx.note ?? '',
        currency: budgets.currency,
        monthlyIncome,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.error || 'Could not evaluate this entry.');
    }
    const updated: Transaction = {
      ...tx,
      verdict: data.verdict,
      feedbackNote: data.shortNote,
    };
    await handleSaveTx(updated);
  };

  const handleGenerateFeedback = async () => {
    if (!user) return;
    setFeedbackLoading(true);
    setFeedbackError(null);
    try {
      const expenses = monthTransactions.filter((t) => t.type === 'expense');
      const totalIncome =
        monthTransactions
          .filter((t) => t.type === 'income')
          .reduce((acc, t) => acc + t.amount, 0) || budgets.monthlyIncomeTarget;
      const totalSpent = expenses.reduce((acc, t) => acc + t.amount, 0);
      const totalInvested = monthTransactions
        .filter((t) => t.type === 'investment')
        .reduce((acc, t) => acc + t.amount, 0);

      const catMap = new Map<string, { spent: number; count: number }>();
      for (const tx of expenses) {
        const curr = catMap.get(tx.category) ?? { spent: 0, count: 0 };
        catMap.set(tx.category, { spent: curr.spent + tx.amount, count: curr.count + 1 });
      }
      const categories = Array.from(catMap.entries()).map(([category, info]) => ({
        category,
        spent: info.spent,
        budget: budgets.categoryBudgets[category] ?? 0,
        count: info.count,
      }));

      const resp = await fetch('/api/advisor/expense-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: budgets.currency,
          monthLabel: getMonthLabel(monthKey),
          monthlyIncome: totalIncome,
          totalSpent,
          totalInvested,
          savingsTargetPct: budgets.savingsTargetPct,
          categories,
          recentExpenses: monthTransactions.slice(0, 35).map((t) => ({
            title: t.title,
            amount: t.amount,
            category: t.category,
            type: t.type,
            date: t.date,
            verdict: t.verdict,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not analyze spending right now.');
      }

      const report: ExpenseFeedbackReport = {
        monthKey,
        headline: data.headline,
        overallAssessment: data.overallAssessment,
        whereToInvest: data.whereToInvest ?? [],
        whereNotToSpend: data.whereNotToSpend ?? [],
        goodPurchases: data.goodPurchases ?? [],
        nextWeekAction: data.nextWeekAction ?? '',
        generatedAt: Date.now(),
      };
      setFeedbackReports((prev) => ({ ...prev, [monthKey]: report }));
      await saveFeedbackReport(user.uid, report);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Unable to generate feedback.');
    } finally {
      setFeedbackLoading(false);
    }
  };

  const handleSaveEvaluation = async (ev: PurchaseEvaluation) => {
    if (!user) return;
    setLoadError(null);
    const previous = evaluations;
    setEvaluations((prev) => [ev, ...prev]);
    try {
      await createEvaluation(user.uid, ev);
    } catch (err) {
      setEvaluations(previous);
      setLoadError(extractErrorMessage(err, 'Could not save this evaluation.'));
      throw err;
    }
  };

  const handleUpdateEvalDecision = async (
    evalId: string,
    decision: 'bought' | 'skipped' | 'watching'
  ) => {
    if (!user) return;
    setLoadError(null);
    const previous = evaluations;
    setEvaluations((prev) =>
      prev.map((e) => (e.id === evalId ? { ...e, decision } : e))
    );
    try {
      await updateEvaluationDecision(user.uid, evalId, decision);
    } catch (err) {
      setEvaluations(previous);
      setLoadError(extractErrorMessage(err, 'Could not update evaluation decision.'));
      throw err;
    }
  };

  const handleDeleteEvaluation = async (evalId: string) => {
    if (!user) return;
    setLoadError(null);
    const previous = evaluations;
    setEvaluations((prev) => prev.filter((e) => e.id !== evalId));
    try {
      await removeEvaluation(user.uid, evalId);
    } catch (err) {
      setEvaluations(previous);
      setLoadError(extractErrorMessage(err, 'Could not remove evaluation.'));
    }
  };

  const handleSavePlan = async (plan: InvestmentPlanItem, isNew: boolean) => {
    if (!user) return;
    setLoadError(null);
    const previous = investmentPlans;
    setInvestmentPlans((prev) =>
      isNew ? [...prev, plan] : prev.map((p) => (p.id === plan.id ? plan : p))
    );
    try {
      await upsertInvestmentPlan(user.uid, plan, isNew);
    } catch (err) {
      setInvestmentPlans(previous);
      setLoadError(extractErrorMessage(err, 'Could not save investment bucket.'));
      throw err;
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (!user) return;
    setLoadError(null);
    const previous = investmentPlans;
    setInvestmentPlans((prev) => prev.filter((p) => p.id !== planId));
    try {
      await removeInvestmentPlan(user.uid, planId);
    } catch (err) {
      setInvestmentPlans(previous);
      setLoadError(extractErrorMessage(err, 'Could not delete investment bucket.'));
    }
  };

  const handleSaveBudgets = async (next: BudgetSettings) => {
    if (!user) return;
    setLoadError(null);
    const previous = budgets;
    setBudgets(next);
    try {
      await saveBudgetSettings(user.uid, next);
    } catch (err) {
      setBudgets(previous);
      setLoadError(extractErrorMessage(err, 'Could not save budget settings.'));
      throw err;
    }
  };

  const handleLoadSampleData = async () => {
    if (!user) return;
    setSeeding(true);
    setLoadError(null);
    try {
      await seedSampleDataForUser(user.uid);
      await refreshFromFirestore(user.uid);
      setMonthKey(CURRENT_DEFAULT_MONTH);
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Could not load sample data.'));
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f6f7f8] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#0d5c46]" />
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === section)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#f6f7f8] text-[#0f172a] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#e4e7ec]">
        <div className="h-14 px-6 flex items-center border-b border-[#e4e7ec]">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="font-display text-lg font-bold tracking-tight text-[#0f172a] whitespace-nowrap"
          >
            Ledgerwise
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#ecf5f2] text-[#0d5c46]'
                    : 'text-[#475467] hover:bg-[#f6f7f8] hover:text-[#0f172a]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-[#e4e7ec] space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 bg-[#f1f3f5] text-[#0f172a] text-xs font-semibold flex items-center justify-center shrink-0">
              {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#0f172a] truncate">
                {user.displayName || 'Ledgerwise user'}
              </p>
              <p className="text-[11px] text-[#667085] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full inline-flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-[#475467] hover:text-[#0f172a] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-[#0f172a]/35"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="w-64 bg-white h-full border-r border-[#e4e7ec] flex flex-col">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#e4e7ec]">
              <span className="font-display text-lg font-bold tracking-tight text-[#0f172a]">
                Ledgerwise
              </span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-[#667085]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium whitespace-nowrap ${
                      active
                        ? 'bg-[#ecf5f2] text-[#0d5c46]'
                        : 'text-[#475467] hover:bg-[#f6f7f8]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="px-4 py-4 border-t border-[#e4e7ec]">
              <p className="text-xs text-[#667085] truncate mb-2">{user.email}</p>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#475467]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-[#e4e7ec] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-[#475467] hover:text-[#0f172a]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#667085] hidden sm:inline">Ledgerwise</span>
              <span className="text-[#d0d5dd] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#0f172a] whitespace-nowrap">
                {activeNavLabel}
              </span>
              <span className="text-[#d0d5dd] hidden md:inline" aria-hidden="true">
                /
              </span>
              <span className="text-xs text-[#667085] hidden md:inline whitespace-nowrap">
                {getMonthLabel(monthKey)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Log entry
          </button>
        </header>

        <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-8 py-8">
          {loadError && (
            <div className="mb-6 bg-[#fef3f2] border border-[#fecdca] px-4 py-3 text-sm text-[#b42318]">
              {loadError}
            </div>
          )}

          {loadingData ? (
            <div className="space-y-6">
              <div className="h-8 w-52 bg-[#e4e7ec]/70 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#e4e7ec] divide-y sm:divide-y-0 sm:divide-x divide-[#e4e7ec]">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="p-5 space-y-3">
                    <div className="h-3 w-24 bg-[#e4e7ec] animate-pulse" />
                    <div className="h-7 w-28 bg-[#e4e7ec] animate-pulse" />
                  </div>
                ))}
              </div>
              <div className="h-44 bg-white border border-[#e4e7ec] animate-pulse" />
            </div>
          ) : (
            <>
              {transactions.length === 0 && section === 'overview' && (
                <div className="mb-6 bg-white border border-[#e4e7ec] p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#0f172a]">
                      Welcome to Ledgerwise
                    </h2>
                    <p className="mt-1 text-sm text-[#475467]">
                      Log your first income or expense, or load a small sample month to see charts and investment feedback right away.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleLoadSampleData()}
                      disabled={seeding}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0f172a] border border-[#d0d5dd] hover:bg-[#f6f7f8] disabled:opacity-50 whitespace-nowrap"
                    >
                      {seeding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Load sample month
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTx(null);
                        setTxModalOpen(true);
                      }}
                      className="px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] whitespace-nowrap"
                    >
                      Log first entry
                    </button>
                  </div>
                </div>
              )}

              {section === 'overview' && (
                <OverviewView
                  monthKey={monthKey}
                  onChangeMonth={setMonthKey}
                  allTransactions={transactions}
                  monthTransactions={monthTransactions}
                  budgets={budgets}
                  feedback={currentFeedback}
                  feedbackLoading={feedbackLoading}
                  feedbackError={feedbackError}
                  onGenerateFeedback={() => void handleGenerateFeedback()}
                  onOpenNewTx={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEditTx={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onNavigate={handleNavigate}
                />
              )}

              {section === 'expenses' && (
                <ExpensesView
                  key={`${monthKey}-${expensesFilter.category ?? 'All'}-${expensesFilter.verdict ?? 'All'}`}
                  monthKey={monthKey}
                  onChangeMonth={setMonthKey}
                  monthTransactions={monthTransactions}
                  budgets={budgets}
                  initialCategory={expensesFilter.category}
                  initialVerdict={expensesFilter.verdict}
                  onOpenNewTx={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onEditTx={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDeleteTx={(id) => void handleDeleteTx(id)}
                  onClassifyTx={handleClassifyTx}
                />
              )}

              {section === 'advisor' && (
                <AdvisorView
                  budgets={budgets}
                  monthTransactions={monthTransactions}
                  evaluations={evaluations}
                  onSaveEvaluation={handleSaveEvaluation}
                  onUpdateDecision={handleUpdateEvalDecision}
                  onDeleteEvaluation={handleDeleteEvaluation}
                  onLogPurchaseAsExpense={handleSaveTx}
                />
              )}

              {section === 'investments' && (
                <InvestmentsView
                  monthKey={monthKey}
                  monthTransactions={monthTransactions}
                  budgets={budgets}
                  plans={investmentPlans}
                  feedback={currentFeedback}
                  feedbackLoading={feedbackLoading}
                  feedbackError={feedbackError}
                  onGenerateFeedback={() => void handleGenerateFeedback()}
                  onSavePlan={handleSavePlan}
                  onDeletePlan={handleDeletePlan}
                />
              )}

              {section === 'budgets' && (
                <BudgetsView
                  budgets={budgets}
                  monthTransactions={monthTransactions}
                  onSaveBudgets={handleSaveBudgets}
                  onLoadSampleData={handleLoadSampleData}
                  hasTransactions={transactions.length > 0}
                />
              )}
            </>
          )}
        </main>
      </div>

      <TransactionModal
        open={txModalOpen}
        initial={editingTx}
        defaultDate={`${monthKey}-20`}
        currency={budgets.currency}
        monthlyIncome={
          monthTransactions
            .filter((t) => t.type === 'income')
            .reduce((acc, t) => acc + t.amount, 0) || budgets.monthlyIncomeTarget
        }
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        onSave={(tx) => {
          handleSaveTx(tx).catch(() => {
            // Error is already surfaced via the workspace error banner and logged in handleFirestoreError.
          });
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Workspace />
    </ErrorBoundary>
  );
}
