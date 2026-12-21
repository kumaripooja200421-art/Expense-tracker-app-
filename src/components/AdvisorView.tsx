import { FormEvent, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import {
  BudgetSettings,
  EXPENSE_CATEGORIES,
  PurchaseEvaluation,
  Transaction,
} from '../types';
import {
  createId,
  formatCurrency,
  getCurrencySymbol,
  todayISO,
  verdictTextClass,
} from '../lib/format';

interface AdvisorViewProps {
  budgets: BudgetSettings;
  monthTransactions: Transaction[];
  evaluations: PurchaseEvaluation[];
  onSaveEvaluation: (ev: PurchaseEvaluation) => Promise<void>;
  onUpdateDecision: (evalId: string, decision: 'bought' | 'skipped' | 'watching') => Promise<void>;
  onDeleteEvaluation: (evalId: string) => Promise<void>;
  onLogPurchaseAsExpense: (tx: Transaction) => Promise<void>;
}

const FREQUENCIES: Array<PurchaseEvaluation['frequency']> = [
  'One-time',
  'Monthly',
  'Weekly',
  'Daily',
];

const QUICK_EXAMPLES = [
  {
    item: 'Daily cafe iced latte',
    amount: '280',
    category: 'Dining & Coffee',
    frequency: 'Daily' as const,
    usagePerYear: '250',
    motivation: 'Morning pick-me-up on the way to work.',
  },
  {
    item: 'Noise-canceling headphones',
    amount: '12500',
    category: 'Learning & Tools',
    frequency: 'One-time' as const,
    usagePerYear: '260',
    motivation: 'Focused deep work in a noisy apartment.',
  },
  {
    item: 'Weekend impulse watch',
    amount: '18000',
    category: 'Shopping',
    frequency: 'One-time' as const,
    usagePerYear: '24',
    motivation: 'Saw a 30% off flash sale email.',
  },
];

export function AdvisorView({
  budgets,
  monthTransactions,
  evaluations,
  onSaveEvaluation,
  onUpdateDecision,
  onDeleteEvaluation,
  onLogPurchaseAsExpense,
}: AdvisorViewProps) {
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Shopping');
  const [frequency, setFrequency] = useState<PurchaseEvaluation['frequency']>('One-time');
  const [usagePerYear, setUsagePerYear] = useState('52');
  const [motivation, setMotivation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeEval, setActiveEval] = useState<PurchaseEvaluation | null>(
    evaluations[0] ?? null
  );

  const { currency } = budgets;
  const monthlyIncome =
    monthTransactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0) || budgets.monthlyIncomeTarget;
  const monthlySpent = monthTransactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const monthlyInvested = monthTransactions
    .filter((t) => t.type === 'investment')
    .reduce((acc, t) => acc + t.amount, 0);
  const monthlySurplus = monthlyIncome - monthlySpent - monthlyInvested;

  const skippedAnnualSavings = evaluations
    .filter((e) => e.decision === 'skipped')
    .reduce((acc, e) => acc + (e.metrics?.annualImpact ?? e.amount), 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    const parsedUsage = Math.max(1, Number(usagePerYear) || 12);
    if (!item.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter what you plan to buy and a valid amount.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/advisor/evaluate-purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item: item.trim(),
          amount: parsedAmount,
          category,
          frequency,
          usagePerYear: parsedUsage,
          motivation: motivation.trim(),
          currency,
          monthlyIncome,
          monthlySpent,
          monthlyInvested,
          monthlySurplus,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not evaluate this purchase right now.');
      }

      const ev: PurchaseEvaluation = {
        id: createId('eval'),
        item: item.trim().slice(0, 140),
        amount: Math.round(parsedAmount * 100) / 100,
        category,
        frequency,
        usagePerYear: parsedUsage,
        motivation: motivation.trim().slice(0, 400) || undefined,
        verdict: data.verdict,
        allocationTag: data.allocationTag,
        headline: data.headline,
        reasoning: data.reasoning,
        betterAlternative: data.betterAlternative,
        investmentIdea: data.investmentIdea,
        waitingRuleDays: Number(data.waitingRuleDays ?? 0),
        metrics: data.metrics,
        decision: 'watching',
        createdAt: Date.now(),
      };
      await onSaveEvaluation(ev);
      setActiveEval(ev);
      setItem('');
      setAmount('');
      setMotivation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate purchase.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogAndMark = async (ev: PurchaseEvaluation) => {
    await onUpdateDecision(ev.id, 'bought');
    if (activeEval?.id === ev.id) {
      setActiveEval({ ...ev, decision: 'bought' });
    }
    await onLogPurchaseAsExpense({
      id: createId('tx'),
      title: ev.item.slice(0, 100),
      amount: ev.amount,
      type: 'expense',
      category: ev.category,
      date: todayISO(),
      paymentMethod: 'Card',
      note: ev.motivation,
      verdict: ev.verdict,
      feedbackNote: ev.headline.slice(0, 280),
      createdAt: Date.now(),
    });
  };

  const handleDecision = async (ev: PurchaseEvaluation, decision: 'skipped' | 'watching') => {
    await onUpdateDecision(ev.id, decision);
    if (activeEval?.id === ev.id) {
      setActiveEval({ ...ev, decision });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0f172a]">
            Purchase advisor
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Test a purchase before you spend — see whether it builds value or is just money spent.
          </p>
        </div>
        {skippedAnnualSavings > 0 && (
          <div className="text-right">
            <p className="text-xs text-[#667085]">Saved by skipping low-value buys</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#0d5c46]">
              {formatCurrency(skippedAnnualSavings, currency)} / yr
            </p>
          </div>
        )}
      </div>

      {/* Two-column evaluator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-[#e4e7ec] p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-[#0f172a]">
              Evaluate a purchase
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Measured against your {formatCurrency(monthlyIncome, currency)} monthly income and{' '}
              {formatCurrency(Math.max(0, monthlySurplus), currency)} remaining cash.
            </p>
          </div>

          <div>
            <label htmlFor="adv-item" className="block text-xs font-medium text-[#344054] mb-1.5">
              What are you considering?
            </label>
            <input
              id="adv-item"
              type="text"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="e.g., Upgraded coffee machine"
              maxLength={140}
              className="w-full h-10 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="adv-amount" className="block text-xs font-medium text-[#344054] mb-1.5">
                Cost ({getCurrencySymbol(currency)})
              </label>
              <input
                id="adv-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
              />
            </div>

            <div>
              <label htmlFor="adv-freq" className="block text-xs font-medium text-[#344054] mb-1.5">
                Frequency
              </label>
              <select
                id="adv-freq"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as PurchaseEvaluation['frequency'])
                }
                className="w-full h-10 px-2.5 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="adv-cat" className="block text-xs font-medium text-[#344054] mb-1.5">
                Category
              </label>
              <select
                id="adv-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-2.5 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="adv-use" className="block text-xs font-medium text-[#344054] mb-1.5">
                Times used per year
              </label>
              <input
                id="adv-use"
                type="number"
                min="1"
                max="1000"
                value={usagePerYear}
                onChange={(e) => setUsagePerYear(e.target.value)}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="adv-why" className="block text-xs font-medium text-[#344054] mb-1.5">
              Why do you want it? (optional)
            </label>
            <textarea
              id="adv-why"
              rows={2}
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              placeholder="Will it save time, replace something broken, or improve health?"
              maxLength={400}
              className="w-full p-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3] resize-none"
            />
          </div>

          {error && <p className="text-xs text-[#b42318]">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50 transition-colors"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Analyzing purchase...' : 'Check if it is worth it'}
          </button>

          <div className="pt-4 border-t border-[#e4e7ec]">
            <p className="text-xs text-[#667085] mb-2">Try an example</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.item}
                  type="button"
                  onClick={() => {
                    setItem(ex.item);
                    setAmount(ex.amount);
                    setCategory(ex.category);
                    setFrequency(ex.frequency);
                    setUsagePerYear(ex.usagePerYear);
                    setMotivation(ex.motivation);
                    setError(null);
                  }}
                  className="text-xs font-medium text-[#0d5c46] hover:underline"
                >
                  {ex.item}
                </button>
              ))}
            </div>
          </div>
        </form>

        {/* Verdict detail panel */}
        <section className="lg:col-span-7 bg-white border border-[#e4e7ec] p-6">
          {!activeEval ? (
            <div className="py-16 text-center max-w-md mx-auto">
              <h2 className="text-base font-semibold text-[#0f172a]">
                No evaluation selected yet
              </h2>
              <p className="mt-2 text-sm text-[#667085] leading-relaxed">
                Enter an item on the left to get an honest breakdown of cost-per-use,
                5-year invested opportunity cost, and whether it is worth buying.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#e4e7ec]">
                <div>
                  <p className="text-xs text-[#667085]">
                    {activeEval.category} · {activeEval.frequency} ·{' '}
                    {formatCurrency(activeEval.amount, currency)}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-[#0f172a]">
                    {activeEval.item}
                  </h2>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-semibold ${verdictTextClass(activeEval.verdict)}`}>
                    {activeEval.verdict}
                  </p>
                  <p className="text-xs text-[#667085] mt-0.5">
                    {activeEval.allocationTag}
                    {activeEval.waitingRuleDays > 0 && ` · wait ${activeEval.waitingRuleDays} days`}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-base font-medium text-[#0f172a]">{activeEval.headline}</p>
                <p className="mt-2 text-sm text-[#475467] leading-relaxed">
                  {activeEval.reasoning}
                </p>
              </div>

              {/* Exact math strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[#e4e7ec] divide-y sm:divide-y-0 sm:divide-x divide-[#e4e7ec]">
                <div className="py-3.5 pr-4">
                  <p className="text-xs text-[#667085]">Cost per use</p>
                  <p className="mt-1 text-base font-semibold font-mono tabular-nums text-[#0f172a]">
                    {formatCurrency(activeEval.metrics.costPerUse, currency)}
                  </p>
                </div>
                <div className="py-3.5 sm:px-4">
                  <p className="text-xs text-[#667085]">Annual cost</p>
                  <p className="mt-1 text-base font-semibold font-mono tabular-nums text-[#0f172a]">
                    {formatCurrency(activeEval.metrics.annualImpact, currency)}
                  </p>
                </div>
                <div className="py-3.5 sm:px-4">
                  <p className="text-xs text-[#667085]">If invested (5 yr)</p>
                  <p className="mt-1 text-base font-semibold font-mono tabular-nums text-[#0d5c46]">
                    {formatCurrency(activeEval.metrics.fiveYearOpportunityCost, currency)}
                  </p>
                </div>
                <div className="py-3.5 sm:pl-4">
                  <p className="text-xs text-[#667085]">Share of income</p>
                  <p className="mt-1 text-base font-semibold font-mono tabular-nums text-[#0f172a]">
                    {activeEval.metrics.percentOfIncome}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-semibold text-[#344054] mb-1.5">
                    Smarter alternative
                  </h3>
                  <p className="text-sm text-[#475467] leading-relaxed">
                    {activeEval.betterAlternative}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#0d5c46] mb-1.5">
                    If you redirect this money
                  </h3>
                  <p className="text-sm text-[#475467] leading-relaxed">
                    {activeEval.investmentIdea}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#e4e7ec]">
                <span className="text-xs text-[#667085]">
                  Decision:{' '}
                  <strong className="text-[#0f172a] capitalize">
                    {activeEval.decision ?? 'watching'}
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDecision(activeEval, 'skipped')}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap ${
                      activeEval.decision === 'skipped'
                        ? 'border-[#0d5c46] bg-[#ecf5f2] text-[#0d5c46]'
                        : 'border-[#d0d5dd] bg-white text-[#0f172a] hover:bg-[#f6f7f8]'
                    }`}
                  >
                    Skip & save
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(activeEval, 'watching')}
                    className={`px-3.5 py-2 text-xs font-medium border transition-colors whitespace-nowrap ${
                      activeEval.decision === 'watching'
                        ? 'border-[#0f172a] bg-[#f1f3f5] text-[#0f172a]'
                        : 'border-[#d0d5dd] bg-white text-[#475467] hover:bg-[#f6f7f8]'
                    }`}
                  >
                    Sleep on it
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLogAndMark(activeEval)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] whitespace-nowrap"
                  >
                    Log as expense
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Saved evaluation history */}
      {evaluations.length > 0 && (
        <section className="bg-white border border-[#e4e7ec]">
          <div className="px-6 py-4 border-b border-[#e4e7ec]">
            <h2 className="text-base font-semibold text-[#0f172a]">Past evaluations</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-xs font-medium text-[#667085]">
                  <th className="py-2.5 px-6 font-medium">Item</th>
                  <th className="py-2.5 px-4 font-medium">Frequency</th>
                  <th className="py-2.5 px-4 font-medium">Verdict</th>
                  <th className="py-2.5 px-4 font-medium">Decision</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f5] text-sm">
                {evaluations.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setActiveEval(ev)}
                    className={`cursor-pointer transition-colors ${
                      activeEval?.id === ev.id ? 'bg-[#f6f7f8]' : 'hover:bg-[#f6f7f8]'
                    }`}
                  >
                    <td className="px-6 py-3 font-medium text-[#0f172a]">{ev.item}</td>
                    <td className="px-4 py-3 text-[#475467]">{ev.frequency}</td>
                    <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${verdictTextClass(ev.verdict)}`}>
                      {ev.verdict}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-[#475467]">
                      {ev.decision ?? 'watching'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-[#0f172a]">
                      {formatCurrency(ev.amount, currency)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${ev.item}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (activeEval?.id === ev.id) setActiveEval(null);
                          void onDeleteEvaluation(ev.id);
                        }}
                        className="p-1.5 text-[#667085] hover:text-[#b42318]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
