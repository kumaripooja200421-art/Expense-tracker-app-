import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import {
  BudgetSettings,
  EXPENSE_CATEGORIES,
  Transaction,
  VerdictType,
} from '../types';
import {
  exportTransactionsCsv,
  formatCurrency,
  formatShortDate,
  getMonthLabel,
  shiftMonth,
  verdictShortLabel,
  verdictTextClass,
} from '../lib/format';

interface ExpensesViewProps {
  monthKey: string;
  onChangeMonth: (next: string) => void;
  monthTransactions: Transaction[];
  budgets: BudgetSettings;
  initialCategory?: string;
  initialVerdict?: VerdictType | 'All';
  onOpenNewTx: () => void;
  onEditTx: (tx: Transaction) => void;
  onDeleteTx: (txId: string) => void;
  onClassifyTx: (tx: Transaction) => Promise<void>;
}

const VERDICT_FILTERS: Array<{ value: VerdictType | 'All'; label: string }> = [
  { value: 'All', label: 'All' },
  { value: 'Good Purchase', label: 'Good purchase' },
  { value: 'Essential Cost', label: 'Essential' },
  { value: 'Pause & Review', label: 'Review' },
  { value: 'Money Spent', label: 'Money spent' },
];

export function ExpensesView({
  monthKey,
  onChangeMonth,
  monthTransactions,
  budgets,
  initialCategory = 'All',
  initialVerdict = 'All',
  onOpenNewTx,
  onEditTx,
  onDeleteTx,
  onClassifyTx,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [verdictFilter, setVerdictFilter] = useState<VerdictType | 'All'>(initialVerdict);
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'investment' | 'income'>('all');
  const [classifyingId, setClassifyingId] = useState<string | null>(null);
  const [classifyError, setClassifyError] = useState<string | null>(null);

  const { currency } = budgets;

  const availableCategories = useMemo(() => {
    const set = new Set<string>(EXPENSE_CATEGORIES);
    monthTransactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort();
  }, [monthTransactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...monthTransactions]
      .filter((t) => {
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (verdictFilter !== 'All') {
          if (t.type !== 'expense' && t.type !== 'investment') return false;
          if (t.verdict !== verdictFilter) return false;
        }
        if (q) {
          const hay = `${t.title} ${t.category} ${t.note ?? ''} ${t.feedbackNote ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [monthTransactions, search, categoryFilter, verdictFilter, typeFilter]);

  const filteredOutflow = filtered
    .filter((t) => t.type !== 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const filteredInflow = filtered
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);

  const handleClassify = async (tx: Transaction) => {
    setClassifyingId(tx.id);
    setClassifyError(null);
    try {
      await onClassifyTx(tx);
    } catch (err) {
      setClassifyError(err instanceof Error ? err.message : 'Unable to classify expense.');
    } finally {
      setClassifyingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0f172a]">
            Everyday ledger
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            Track daily spending, filter by value verdict, and catch low-return habits early.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center border border-[#e4e7ec] bg-white">
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonth(monthKey, -1))}
              aria-label="Previous month"
              className="p-2 text-[#475467] hover:text-[#0f172a] hover:bg-[#f6f7f8]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-sm font-medium text-[#0f172a] min-w-[136px] text-center whitespace-nowrap">
              {getMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(shiftMonth(monthKey, 1))}
              aria-label="Next month"
              className="p-2 text-[#475467] hover:text-[#0f172a] hover:bg-[#f6f7f8]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => exportTransactionsCsv(filtered, currency)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0f172a] bg-white border border-[#d0d5dd] hover:bg-[#f6f7f8] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white border border-[#e4e7ec] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search entries, categories, or notes"
              className="w-full h-9 pl-9 pr-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3]"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            aria-label="Filter by entry type"
            className="h-9 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
          >
            <option value="all">All types</option>
            <option value="expense">Expenses only</option>
            <option value="investment">Investments only</option>
            <option value="income">Income only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-9 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
          >
            <option value="All">All categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#f1f3f5]">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f1f3f5]">
            {VERDICT_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setVerdictFilter(f.value)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  verdictFilter === f.value
                    ? 'bg-white text-[#0f172a] shadow-xs'
                    : 'text-[#667085] hover:text-[#0f172a]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="text-xs font-mono tabular-nums text-[#475467] whitespace-nowrap">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
            {filteredOutflow > 0 && ` · Out ${formatCurrency(filteredOutflow, currency)}`}
            {filteredInflow > 0 && ` · In ${formatCurrency(filteredInflow, currency)}`}
          </div>
        </div>
      </div>

      {classifyError && (
        <div className="bg-[#fef3f2] border border-[#fecdca] px-4 py-3 text-sm text-[#b42318]">
          {classifyError}
        </div>
      )}

      {/* High-density ledger table */}
      <div className="bg-white border border-[#e4e7ec] overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-[#475467]">
              No matching entries for these filters.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {(search || categoryFilter !== 'All' || verdictFilter !== 'All' || typeFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('All');
                    setVerdictFilter('All');
                    setTypeFilter('all');
                  }}
                  className="px-4 py-2 text-xs font-medium text-[#0f172a] border border-[#d0d5dd] hover:bg-[#f6f7f8]"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenNewTx}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635]"
              >
                Log entry
              </button>
            </div>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[#e4e7ec] text-xs font-medium text-[#667085]">
                <th className="py-3 px-6 font-medium">Entry</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Method</th>
                <th className="py-3 px-4 font-medium">Verdict</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-6 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f5] text-sm">
              {filtered.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#f6f7f8] transition-colors">
                  <td className="px-6 py-3">
                    <div className="font-medium text-[#0f172a]">{tx.title}</div>
                    {(tx.feedbackNote || tx.note) && (
                      <div className="text-xs text-[#667085] mt-0.5 max-w-md truncate">
                        {tx.feedbackNote || tx.note}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#475467] whitespace-nowrap">{tx.category}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#667085] whitespace-nowrap">
                    {formatShortDate(tx.date)}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#667085] whitespace-nowrap">
                    {tx.paymentMethod}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                    {tx.type === 'income' ? (
                      <span className="text-[#475467]">Income</span>
                    ) : tx.type === 'investment' ? (
                      <span className="text-[#0d5c46]">Investment</span>
                    ) : tx.verdict ? (
                      <span className={verdictTextClass(tx.verdict)}>
                        {verdictShortLabel(tx.verdict)}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleClassify(tx)}
                        disabled={classifyingId === tx.id}
                        className="inline-flex items-center gap-1 text-[#0d5c46] hover:underline disabled:opacity-50"
                      >
                        {classifyingId === tx.id && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        {classifyingId === tx.id ? 'Checking...' : 'Check value'}
                      </button>
                    )}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                      tx.type === 'income' || tx.type === 'investment'
                        ? 'text-[#0d5c46]'
                        : 'text-[#0f172a]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '−'}
                    {formatCurrency(tx.amount, currency)}
                  </td>
                  <td className="px-6 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditTx(tx)}
                        aria-label={`Edit ${tx.title}`}
                        className="p-1.5 text-[#667085] hover:text-[#0f172a] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTx(tx.id)}
                        aria-label={`Delete ${tx.title}`}
                        className="p-1.5 text-[#667085] hover:text-[#b42318] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
