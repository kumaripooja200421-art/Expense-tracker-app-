import { FormEvent, useMemo, useState } from 'react';
import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  BudgetSettings,
  ExpenseFeedbackReport,
  INVESTMENT_CATEGORIES,
  InvestmentPlanItem,
  Transaction,
} from '../types';
import {
  computeMonthlyCompoundSeries,
  createId,
  formatCurrency,
  getCurrencySymbol,
  getMonthLabel,
} from '../lib/format';
import { CompoundGrowthChart } from './Charts';

interface InvestmentsViewProps {
  monthKey: string;
  monthTransactions: Transaction[];
  budgets: BudgetSettings;
  plans: InvestmentPlanItem[];
  feedback: ExpenseFeedbackReport | null;
  feedbackLoading: boolean;
  feedbackError: string | null;
  onGenerateFeedback: () => void;
  onSavePlan: (plan: InvestmentPlanItem, isNew: boolean) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
}

export function InvestmentsView({
  monthKey,
  monthTransactions,
  budgets,
  plans,
  feedback,
  feedbackLoading,
  feedbackError,
  onGenerateFeedback,
  onSavePlan,
  onDeletePlan,
}: InvestmentsViewProps) {
  const { currency } = budgets;
  const totalIncome =
    monthTransactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0) || budgets.monthlyIncomeTarget;
  const totalSpent = monthTransactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalInvested = monthTransactions
    .filter((t) => t.type === 'investment')
    .reduce((acc, t) => acc + t.amount, 0);
  const unallocatedSurplus = Math.max(0, totalIncome - totalSpent - totalInvested);

  const moneySpentTotal = monthTransactions
    .filter((t) => t.type === 'expense' && t.verdict === 'Money Spent')
    .reduce((acc, t) => acc + t.amount, 0);

  // Interactive projection calculator
  const [monthlyRedirect, setMonthlyRedirect] = useState(() =>
    Math.max(
      currency === 'INR' ? 2000 : 100,
      Math.round((unallocatedSurplus + moneySpentTotal) || (currency === 'INR' ? 10000 : 400))
    )
  );
  const [expectedReturn, setExpectedReturn] = useState(11);
  const [years, setYears] = useState(10);

  // Add plan form
  const [showAddPlan, setShowAddPlan] = useState(false);
  const [planName, setPlanName] = useState('');
  const [planBucket, setPlanBucket] = useState<string>(INVESTMENT_CATEGORIES[0]);
  const [planMonthly, setPlanMonthly] = useState(currency === 'INR' ? '10000' : '250');
  const [planBalance, setPlanBalance] = useState('0');
  const [planTarget, setPlanTarget] = useState(currency === 'INR' ? '500000' : '15000');
  const [planReturn, setPlanReturn] = useState(currency === 'INR' ? '11' : '7.5');

  const startingBalance = plans.reduce((acc, p) => acc + p.currentBalance, 0);
  const series = useMemo(
    () => computeMonthlyCompoundSeries(monthlyRedirect, expectedReturn, years, startingBalance),
    [monthlyRedirect, expectedReturn, years, startingBalance]
  );
  const finalPoint = series[series.length - 1];
  const totalPlannedMonthly = plans.reduce((acc, p) => acc + p.monthlyAmount, 0);

  const handleAddPlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    await onSavePlan(
      {
        id: createId('inv'),
        name: planName.trim().slice(0, 100),
        bucket: planBucket,
        monthlyAmount: Math.max(0, Number(planMonthly) || 0),
        currentBalance: Math.max(0, Number(planBalance) || 0),
        targetBalance: Math.max(0, Number(planTarget) || 0),
        annualReturnPct: Math.min(50, Math.max(0, Number(planReturn) || 7)),
      },
      true
    );
    setPlanName('');
    setShowAddPlan(false);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0f172a]">
            Investments & feedback
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Turn unallocated surplus and avoided leaks into clear, steady allocation moves.
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerateFeedback}
          disabled={feedbackLoading || monthTransactions.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50 whitespace-nowrap"
        >
          {feedbackLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          {feedbackLoading
            ? 'Auditing expenses...'
            : feedback
            ? 'Re-run spending audit'
            : `Audit ${getMonthLabel(monthKey)}`}
        </button>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#e4e7ec] divide-y sm:divide-y-0 sm:divide-x divide-[#e4e7ec]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Unallocated cash left</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0f172a]">
            {formatCurrency(unallocatedSurplus, currency)}
          </p>
          <p className="mt-1 text-xs text-[#667085]">Available to assign this month</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Current portfolio balance</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#0d5c46]">
            {formatCurrency(startingBalance, currency)}
          </p>
          <p className="mt-1 text-xs text-[#667085]">
            {formatCurrency(totalPlannedMonthly, currency)}/mo across {plans.length}{' '}
            {plans.length === 1 ? 'bucket' : 'buckets'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#667085]">Potential leak recovery</p>
          <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#b42318]">
            {formatCurrency(moneySpentTotal, currency)}
          </p>
          <p className="mt-1 text-xs text-[#667085]">
            Marked &ldquo;Money spent&rdquo; in {getMonthLabel(monthKey)}
          </p>
        </div>
      </div>

      {/* Full Gemini Audit Feedback */}
      {feedbackError && (
        <div className="bg-[#fef3f2] border border-[#fecdca] px-4 py-3 text-sm text-[#b42318]">
          {feedbackError}
        </div>
      )}

      {feedback ? (
        <section className="bg-white border border-[#e4e7ec] p-6 space-y-6">
          <div className="pb-5 border-b border-[#e4e7ec]">
            <p className="text-xs font-medium text-[#0d5c46]">
              Audit summary · {getMonthLabel(feedback.monthKey)}
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#0f172a]">{feedback.headline}</h2>
            <p className="mt-2 text-sm text-[#475467] leading-relaxed max-w-3xl">
              {feedback.overallAssessment}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div>
              <h3 className="text-sm font-semibold text-[#0d5c46] mb-3">
                Where to invest
              </h3>
              <div className="divide-y divide-[#e4e7ec]">
                {feedback.whereToInvest.map((rec, i) => (
                  <div key={`${rec.title}-${i}`} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-sm font-semibold text-[#0f172a]">{rec.title}</span>
                      <span className="text-sm font-mono tabular-nums text-[#0d5c46] shrink-0">
                        {formatCurrency(rec.suggestedMonthlyAmount, currency)}/mo
                      </span>
                    </div>
                    <p className="text-xs text-[#667085]">
                      {rec.bucket} · {rec.priority} priority
                    </p>
                    <p className="text-xs text-[#475467] leading-relaxed pt-0.5">
                      {rec.rationale}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#b42318] mb-3">
                Where not to spend
              </h3>
              <div className="divide-y divide-[#e4e7ec]">
                {feedback.whereNotToSpend.map((leak, i) => (
                  <div key={`${leak.area}-${i}`} className="py-3.5 space-y-1">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="text-sm font-semibold text-[#0f172a]">{leak.area}</span>
                      <span className="text-sm font-mono tabular-nums text-[#b42318] shrink-0">
                        −{formatCurrency(leak.estimatedMonthlyLeak, currency)}/mo
                      </span>
                    </div>
                    <p className="text-xs text-[#475467] leading-relaxed">{leak.reason}</p>
                    <p className="text-xs text-[#0d5c46] pt-0.5">
                      Swap: {leak.practicalSwap}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-[#e4e7ec] grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold text-[#344054] mb-2">
                Smart purchases worth keeping
              </h3>
              <ul className="space-y-1.5 text-sm text-[#475467]">
                {feedback.goodPurchases.map((gp, i) => (
                  <li key={`${gp.item}-${i}`}>
                    <strong className="text-[#0f172a]">{gp.item}:</strong> {gp.whyGood}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[#0d5c46] mb-2">
                Focus for the next 7 days
              </h3>
              <p className="text-sm text-[#0f172a] leading-relaxed">{feedback.nextWeekAction}</p>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-[#e4e7ec] p-8 text-center">
          <h2 className="text-base font-semibold text-[#0f172a]">
            Run your first spending-to-investment audit
          </h2>
          <p className="mt-1.5 text-sm text-[#667085] max-w-lg mx-auto">
            Click &ldquo;Audit {getMonthLabel(monthKey)}&rdquo; above to get tailored feedback on
            where to invest your surplus, which expenses to cut, and which purchases paid off.
          </p>
        </section>
      )}

      {/* Compound Growth Projection */}
      <section className="bg-white border border-[#e4e7ec] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-semibold text-[#0f172a]">
              Compounding projection
            </h2>
            <p className="text-xs text-[#667085] mt-0.5">
              See what redirecting everyday leaks into steady investments could grow to over time.
            </p>
          </div>
          {finalPoint && (
            <p className="text-sm font-mono tabular-nums text-[#0d5c46] font-semibold">
              {formatCurrency(finalPoint.total, currency)} in {years} years
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-4 space-y-5">
            <div>
              <div className="flex justify-between text-xs mb-2">
                <label htmlFor="calc-monthly" className="font-medium text-[#344054]">
                  Monthly contribution
                </label>
                <span className="font-mono tabular-nums text-[#0f172a]">
                  {formatCurrency(monthlyRedirect, currency)}/mo
                </span>
              </div>
              <input
                id="calc-monthly"
                type="range"
                min={currency === 'INR' ? 1000 : 50}
                max={currency === 'INR' ? 100000 : 5000}
                step={currency === 'INR' ? 1000 : 50}
                value={Math.min(monthlyRedirect, currency === 'INR' ? 100000 : 5000)}
                onChange={(e) => setMonthlyRedirect(Number(e.target.value))}
                className="w-full ledger-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-2">
                <label htmlFor="calc-return" className="font-medium text-[#344054]">
                  Estimated annual return
                </label>
                <span className="font-mono tabular-nums text-[#0f172a]">{expectedReturn}%</span>
              </div>
              <input
                id="calc-return"
                type="range"
                min="1"
                max="14"
                step="0.5"
                value={expectedReturn}
                onChange={(e) => setExpectedReturn(Number(e.target.value))}
                className="w-full ledger-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-2">
                <label htmlFor="calc-years" className="font-medium text-[#344054]">
                  Time horizon
                </label>
                <span className="font-mono tabular-nums text-[#0f172a]">{years} years</span>
              </div>
              <input
                id="calc-years"
                type="range"
                min="3"
                max="30"
                step="1"
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="w-full ledger-slider"
              />
            </div>

            <p className="text-[11px] text-[#667085] leading-relaxed">
              Projection assumes monthly compounding from your current tracked balance of{' '}
              {formatCurrency(startingBalance, currency)}. Educational illustration only — real
              market returns vary.
            </p>
          </div>

          <div className="lg:col-span-8">
            <CompoundGrowthChart points={series} currency={currency} />
          </div>
        </div>
      </section>

      {/* Investment Buckets Tracker */}
      <section className="bg-white border border-[#e4e7ec]">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#e4e7ec]">
          <div>
            <h2 className="text-base font-semibold text-[#0f172a]">Your investment buckets</h2>
            <p className="text-xs text-[#667085] mt-0.5">
              Track progress across emergency savings, index funds, and long-term goals.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddPlan((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] border border-[#d0d5dd] hover:bg-[#f6f7f8] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add bucket
          </button>
        </div>

        {showAddPlan && (
          <form
            onSubmit={handleAddPlan}
            className="px-6 py-5 border-b border-[#e4e7ec] bg-[#f6f7f8] grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#344054] mb-1">Name</label>
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g., Global Index Fund"
                className="w-full h-9 px-3 text-sm border border-[#d0d5dd] bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#344054] mb-1">Bucket</label>
              <select
                value={planBucket}
                onChange={(e) => setPlanBucket(e.target.value)}
                className="w-full h-9 px-2 text-sm border border-[#d0d5dd] bg-white"
              >
                {INVESTMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#344054] mb-1">
                Monthly ({getCurrencySymbol(currency)})
              </label>
              <input
                type="number"
                min="0"
                value={planMonthly}
                onChange={(e) => setPlanMonthly(e.target.value)}
                className="w-full h-9 px-2 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#344054] mb-1">
                Balance / Target
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  value={planBalance}
                  onChange={(e) => setPlanBalance(e.target.value)}
                  aria-label="Current balance"
                  className="w-1/2 h-9 px-2 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white"
                />
                <input
                  type="number"
                  min="0"
                  value={planTarget}
                  onChange={(e) => setPlanTarget(e.target.value)}
                  aria-label="Target balance"
                  className="w-1/2 h-9 px-2 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                value={planReturn}
                onChange={(e) => setPlanReturn(e.target.value)}
                aria-label="Expected annual return percent"
                className="w-16 h-9 px-2 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white"
                title="Expected annual return %"
              />
              <button
                type="submit"
                className="flex-1 h-9 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635]"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {plans.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#667085]">
            No investment buckets added yet. Add one above to track your targets.
          </div>
        ) : (
          <div className="divide-y divide-[#f1f3f5]">
            {plans.map((p) => {
              const pct =
                p.targetBalance > 0
                  ? Math.min(100, Math.round((p.currentBalance / p.targetBalance) * 100))
                  : 0;
              return (
                <div key={p.id} className="px-6 py-4 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div>
                      <span className="text-sm font-semibold text-[#0f172a]">{p.name}</span>
                      <span className="ml-2 text-xs text-[#667085]">
                        {p.bucket} · {p.annualReturnPct}% est. return
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs font-mono tabular-nums text-[#475467]">
                        {formatCurrency(p.monthlyAmount, currency)}/mo ·{' '}
                        <strong className="text-[#0f172a]">
                          {formatCurrency(p.currentBalance, currency)}
                        </strong>{' '}
                        / {formatCurrency(p.targetBalance, currency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete ${p.name}`}
                        onClick={() => void onDeletePlan(p.id)}
                        className="p-1 text-[#667085] hover:text-[#b42318]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-[#eef0f3] overflow-hidden">
                    <div
                      className="h-full bg-[#0d5c46] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
