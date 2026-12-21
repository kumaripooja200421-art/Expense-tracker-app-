import { FormEvent, useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import {
  BudgetSettings,
  CurrencyCode,
  EXPENSE_CATEGORIES,
  Transaction,
} from '../types';
import { formatCurrency, getCurrencySymbol } from '../lib/format';

interface BudgetsViewProps {
  budgets: BudgetSettings;
  monthTransactions: Transaction[];
  onSaveBudgets: (next: BudgetSettings) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  hasTransactions: boolean;
}

const CURRENCIES: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'INR', label: 'INR (₹)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
];

export function BudgetsView({
  budgets,
  monthTransactions,
  onSaveBudgets,
  onLoadSampleData,
  hasTransactions,
}: BudgetsViewProps) {
  const [draft, setDraft] = useState<BudgetSettings>(budgets);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setDraft(budgets);
  }, [budgets]);

  const spentByCategory = new Map<string, number>();
  monthTransactions
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      spentByCategory.set(t.category, (spentByCategory.get(t.category) ?? 0) + t.amount);
    });

  const totalBudgeted = Object.values(draft.categoryBudgets).reduce(
    (acc, v) => acc + (Number(v) || 0),
    0
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveBudgets(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onLoadSampleData();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0f172a]">
          Budgets & goals
        </h1>
        <p className="mt-1 text-sm text-[#475467]">
          Set realistic category caps so Ledgerwise can flag overspending and investment headroom.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="bg-white border border-[#e4e7ec] p-6">
          <h2 className="text-base font-semibold text-[#0f172a] mb-5">Core settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label htmlFor="cfg-currency" className="block text-xs font-medium text-[#344054] mb-1.5">
                Currency
              </label>
              <select
                id="cfg-currency"
                value={draft.currency}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    currency: e.target.value as CurrencyCode,
                  }))
                }
                className="w-full h-10 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cfg-income" className="block text-xs font-medium text-[#344054] mb-1.5">
                Monthly income target ({getCurrencySymbol(draft.currency)})
              </label>
              <input
                id="cfg-income"
                type="number"
                min="0"
                step="50"
                value={draft.monthlyIncomeTarget}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    monthlyIncomeTarget: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
              />
            </div>

            <div>
              <label htmlFor="cfg-savings" className="block text-xs font-medium text-[#344054] mb-1.5">
                Target invest / savings rate (%)
              </label>
              <input
                id="cfg-savings"
                type="number"
                min="0"
                max="95"
                value={draft.savingsTargetPct}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    savingsTargetPct: Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
              />
            </div>
          </div>
        </section>

        <section className="bg-white border border-[#e4e7ec]">
          <div className="flex flex-wrap items-baseline justify-between gap-4 px-6 py-4 border-b border-[#e4e7ec]">
            <div>
              <h2 className="text-base font-semibold text-[#0f172a]">Monthly category limits</h2>
              <p className="text-xs text-[#667085] mt-0.5">
                Total budgeted: {formatCurrency(totalBudgeted, draft.currency)} /{' '}
                {formatCurrency(draft.monthlyIncomeTarget, draft.currency)} income target
              </p>
            </div>
            <div className="flex items-center gap-3">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0d5c46]">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save limits
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#f1f3f5]">
            {EXPENSE_CATEGORIES.map((category) => {
              const limit = Number(draft.categoryBudgets[category] ?? 0);
              const spent = spentByCategory.get(category) ?? 0;
              const isOver = limit > 0 && spent > limit;
              return (
                <div
                  key={category}
                  className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-[180px]">
                    <p className="text-sm font-medium text-[#0f172a]">{category}</p>
                    <p className={`text-xs font-mono tabular-nums ${isOver ? 'text-[#b42318]' : 'text-[#667085]'}`}>
                      {formatCurrency(spent, draft.currency)} spent this month
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#667085]">
                      {getCurrencySymbol(draft.currency)}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={limit}
                      aria-label={`${category} monthly limit`}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          categoryBudgets: {
                            ...prev.categoryBudgets,
                            [category]: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-28 h-9 px-3 text-sm text-right font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </form>

      {!hasTransactions && (
        <section className="bg-white border border-[#e4e7ec] p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#0f172a]">Start with sample data</h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Add a realistic set of sample entries, investment buckets, and one purchase evaluation to explore every screen immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0f172a] border border-[#d0d5dd] hover:bg-[#f6f7f8] disabled:opacity-50"
          >
            {seeding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Load sample month
          </button>
        </section>
      )}
    </div>
  );
}
