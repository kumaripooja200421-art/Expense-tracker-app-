import { ArrowRight, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import {
  BudgetSettings,
  ExpenseFeedbackReport,
  NavSection,
  Transaction,
  VerdictType,
} from '../types';
import {
  formatCurrency,
  formatShortDate,
  getMonthLabel,
  shiftMonth,
  verdictShortLabel,
  verdictTextClass,
} from '../lib/format';
import {
  CashFlowCompareChart,
  SpendMixChart,
  VerdictDistributionBar,
} from './Charts';

interface OverviewViewProps {
  monthKey: string;
  onChangeMonth: (next: string) => void;
  allTransactions: Transaction[];
  monthTransactions: Transaction[];
  budgets: BudgetSettings;
  feedback: ExpenseFeedbackReport | null;
  feedbackLoading: boolean;
  feedbackError: string | null;
  onGenerateFeedback: () => void;
  onOpenNewTx: () => void;
  onEditTx: (tx: Transaction) => void;
  onNavigate: (section: NavSection, filter?: { category?: string; verdict?: VerdictType | 'All' }) => void;
}

export function OverviewView({
  monthKey,
  onChangeMonth,
  allTransactions,
  monthTransactions,
  budgets,
  feedback,
  feedbackLoading,
  feedbackError,
  onGenerateFeedback,
  onOpenNewTx,
  onEditTx,
  onNavigate,
}: OverviewViewProps) {
  const { currency } = budgets;
  const expenses = monthTransactions.filter((t) => t.type === 'expense');
  const incomes = monthTransactions.filter((t) => t.type === 'income');
  const investments = monthTransactions.filter((t) => t.type === 'investment');

  const totalIncome = incomes.reduce((acc, t) => acc + t.amount, 0);
  const totalSpent = expenses.reduce((acc, t) => acc + t.amount, 0);
  const totalInvested = investments.reduce((acc, t) => acc + t.amount, 0);
  const unallocated = totalIncome - totalSpent - totalInvested;
  const investRate = totalIncome > 0 ? Math.round((totalInvested / totalIncome) * 100) : 0;

  const moneySpentItems = expenses.filter((t) => t.verdict === 'Money Spent');
  const moneySpentTotal = moneySpentItems.reduce((acc, t) => acc + t.amount, 0);

  // Category spend vs budget
  const catTotals = new Map<string, number>();
  for (const tx of expenses) {
    catTotals.set(tx.category, (catTotals.get(tx.category) ?? 0) + tx.amount);
  }
  const spendMixData = Array.from(catTotals.entries())
    .map(([category, spent]) => ({
      category,
      spent,
      budget: budgets.categoryBudgets[category] ?? 0,
    }))
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 6);

  // Verdict distribution
  const verdictGroups: Array<{
    key: VerdictType | 'Unreviewed';
    label: string;
    color: string;
    textColor: string;
  }> = [
    { key: 'Good Purchase', label: 'Good purchases', color: '#0d5c46', textColor: 'text-[#0d5c46]' },
    { key: 'Essential Cost', label: 'Essential costs', color: '#475467', textColor: 'text-[#344054]' },
    { key: 'Pause & Review', label: 'Review / discretionary', color: '#c27803', textColor: 'text-[#a15c07]' },
    { key: 'Money Spent', label: 'Just money spent', color: '#b42318', textColor: 'text-[#b42318]' },
    { key: 'Unreviewed', label: 'Not yet reviewed', color: '#d0d5dd', textColor: 'text-[#667085]' },
  ];

  const verdictSlices = verdictGroups
    .map((g) => {
      const matched = expenses.filter((t) =>
        g.key === 'Unreviewed' ? !t.verdict : t.verdict === g.key
      );
      return {
        label: g.label,
        amount: matched.reduce((acc, t) => acc + t.amount, 0),
        count: matched.length,
        color: g.color,
        textColor: g.textColor,
      };
    })
    .filter((s) => s.count > 0 || s.label !== 'Not yet reviewed');

  // Previous month vs selected month comparison
  const prevMonthKey = shiftMonth(monthKey, -1);
  const prevTxs = allTransactions.filter((t) => t.date.startsWith(prevMonthKey));
  const compareData = [
    {
      label: getMonthLabel(prevMonthKey).split(' ')[0],
      income: prevTxs.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0),
      spent: prevTxs.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0),
      invested: prevTxs.filter((t) => t.type === 'investment').reduce((a, t) => a + t.amount, 0),
    },
    {
      label: getMonthLabel(monthKey).split(' ')[0],
      income: totalIncome,
      spent: totalSpent,
      invested: totalInvested,
    },
  ];

  const recentTxs = [...monthTransactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 7);

  return (
    <div className="space-y-8">
      {/* Editorial header + Month selector */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0f172a]">
            Monthly overview
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            See where your cash goes, which purchases add value, and how much you can put to work.
          </p>
        </div>
        <div className="flex items-center border border-[#e4e7ec] bg-white">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(monthKey, -1))}
            aria-label="Previous month"
            className="p-2 text-[#475467] hover:text-[#0f172a] hover:bg-[#f6f7f8] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 text-sm font-medium text-[#0f172a] min-w-[140px] text-center whitespace-nowrap">
            {getMonthLabel(monthKey)}
          </span>
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonth(monthKey, 1))}
            aria-label="Next month"
            className="p-2 text-[#475467] hover:text-[#0f172a] hover:bg-[#f6f7f8] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#e4e7ec] divide-y sm:divide-y-0 sm:divide-x divide-[#e4e7ec]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Monthly income</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {formatCurrency(totalIncome, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            {incomes.length} {incomes.length === 1 ? 'deposit' : 'deposits'} · target{' '}
            {formatCurrency(budgets.monthlyIncomeTarget, currency)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Everyday spending</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {formatCurrency(totalSpent, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            {expenses.length} entries ·{' '}
            {unallocated >= 0
              ? `${formatCurrency(unallocated, currency)} unallocated`
              : `${formatCurrency(Math.abs(unallocated), currency)} over income`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Invested this month</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0d5c46]">
            {formatCurrency(totalInvested, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[#475467]">
            {investRate}% of income · goal {budgets.savingsTargetPct}%
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Flagged as money spent</p>
          <p
            className={`mt-2 text-2xl font-semibold font-mono tabular-nums ${
              moneySpentTotal > 0 ? 'text-[#b42318]' : 'text-[#0f172a]'
            }`}
          >
            {formatCurrency(moneySpentTotal, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[#667085]">
            {moneySpentItems.length}{' '}
            {moneySpentItems.length === 1 ? 'low-return item' : 'low-return items'} ·{' '}
            <button
              type="button"
              onClick={() => onNavigate('expenses', { verdict: 'Money Spent' })}
              className="text-[#0d5c46] hover:underline"
            >
              Inspect
            </button>
          </p>
        </div>
      </div>

      {/* Spending Audit & Advisor Feedback Strip */}
      <section className="bg-white border border-[#e4e7ec] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#0d5c46]">
              Advisor feedback · {getMonthLabel(monthKey)}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#0f172a]">
              {feedback
                ? feedback.headline
                : 'Find out where to invest your surplus and where to stop leaking cash'}
            </h2>
            <p className="mt-1.5 text-sm text-[#475467] leading-relaxed">
              {feedback
                ? feedback.overallAssessment
                : 'Run an instant review of your logged expenses to separate smart purchases from avoidable spending, and get concrete places to redirect extra money.'}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {feedback && (
              <button
                type="button"
                onClick={() => onNavigate('investments')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0f172a] border border-[#d0d5dd] hover:bg-[#f6f7f8] transition-colors whitespace-nowrap"
              >
                Full plan
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onGenerateFeedback}
              disabled={feedbackLoading || monthTransactions.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {feedbackLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {feedbackLoading
                ? 'Analyzing ledger...'
                : feedback
                ? 'Refresh feedback'
                : 'Analyze my spending'}
            </button>
          </div>
        </div>

        {feedbackError && (
          <p className="mt-4 text-sm text-[#b42318] border-t border-[#e4e7ec] pt-4">
            {feedbackError}
          </p>
        )}

        {feedback && (
          <div className="mt-6 pt-6 border-t border-[#e4e7ec] grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="text-xs font-semibold text-[#0d5c46] mb-3">
                Where to invest next
              </h3>
              <ul className="divide-y divide-[#e4e7ec]">
                {feedback.whereToInvest.slice(0, 3).map((rec, i) => (
                  <li key={`${rec.title}-${i}`} className="py-2.5 flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0f172a]">{rec.title}</p>
                      <p className="text-xs text-[#667085] mt-0.5">{rec.bucket}</p>
                    </div>
                    <span className="text-sm font-mono tabular-nums text-[#0d5c46] shrink-0">
                      {formatCurrency(rec.suggestedMonthlyAmount, currency)}/mo
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#b42318] mb-3">
                Where to trim or skip
              </h3>
              <ul className="divide-y divide-[#e4e7ec]">
                {feedback.whereNotToSpend.slice(0, 3).map((leak, i) => (
                  <li key={`${leak.area}-${i}`} className="py-2.5 flex items-baseline justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0f172a]">{leak.area}</p>
                      <p className="text-xs text-[#667085] mt-0.5">{leak.practicalSwap}</p>
                    </div>
                    <span className="text-sm font-mono tabular-nums text-[#b42318] shrink-0">
                      −{formatCurrency(leak.estimatedMonthlyLeak, currency)}/mo
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* Two-column analytics grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#e4e7ec] p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0f172a]">
                Spending by category
              </h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Tick marks show your monthly category limit. Click any row to filter entries.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-[#0d5c46] hover:underline whitespace-nowrap shrink-0"
            >
              Edit limits
            </button>
          </div>
          <SpendMixChart
            data={spendMixData}
            currency={currency}
            onSelectCategory={(cat) => onNavigate('expenses', { category: cat })}
          />
        </section>

        <section className="lg:col-span-5 bg-white border border-[#e4e7ec] p-6 flex flex-col justify-between gap-8">
          <div>
            <h2 className="text-base font-semibold text-[#0f172a]">
              Good purchase vs. money spent
            </h2>
            <p className="text-xs text-[#667085] mt-0.5 mb-5">
              Share of {getMonthLabel(monthKey)} expenses by value verdict
            </p>
            <VerdictDistributionBar
              slices={verdictSlices}
              total={totalSpent}
              currency={currency}
            />
          </div>

          <div className="pt-5 border-t border-[#e4e7ec]">
            <h3 className="text-sm font-semibold text-[#0f172a] mb-3">
              Month-over-month cash flow
            </h3>
            <CashFlowCompareChart data={compareData} currency={currency} />
          </div>
        </section>
      </div>

      {/* Recent ledger table */}
      <section className="bg-white border border-[#e4e7ec]">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-[#e4e7ec]">
          <div>
            <h2 className="text-base font-semibold text-[#0f172a]">Recent activity</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Latest entries recorded in {getMonthLabel(monthKey)}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-[#475467] hover:text-[#0f172a] whitespace-nowrap"
            >
              View full ledger
            </button>
            <button
              type="button"
              onClick={onOpenNewTx}
              className="text-xs font-medium text-[#0d5c46] hover:underline whitespace-nowrap"
            >
              Log entry
            </button>
          </div>
        </div>

        {recentTxs.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-[#475467]">
              No entries logged for {getMonthLabel(monthKey)} yet.
            </p>
            <button
              type="button"
              onClick={onOpenNewTx}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635]"
            >
              Log first entry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-xs font-medium text-[#667085]">
                  <th className="py-2.5 px-6 font-medium">Entry</th>
                  <th className="py-2.5 px-4 font-medium">Category</th>
                  <th className="py-2.5 px-4 font-medium">Date</th>
                  <th className="py-2.5 px-4 font-medium">Verdict</th>
                  <th className="py-2.5 px-6 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f5] text-sm">
                {recentTxs.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => onEditTx(tx)}
                    className="h-11 hover:bg-[#f6f7f8] cursor-pointer transition-colors"
                  >
                    <td className="px-6 py-2.5 font-medium text-[#0f172a]">
                      {tx.title}
                    </td>
                    <td className="px-4 py-2.5 text-[#475467]">
                      {tx.category}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#667085] tabular-nums whitespace-nowrap">
                      {formatShortDate(tx.date)}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium whitespace-nowrap">
                      {tx.type === 'income' ? (
                        <span className="text-[#475467]">Income</span>
                      ) : tx.type === 'investment' ? (
                        <span className="text-[#0d5c46]">Investment</span>
                      ) : (
                        <span className={verdictTextClass(tx.verdict)}>
                          {verdictShortLabel(tx.verdict)}
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-6 py-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-[#0d5c46]'
                          : tx.type === 'investment'
                          ? 'text-[#0d5c46]'
                          : 'text-[#0f172a]'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '−'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
