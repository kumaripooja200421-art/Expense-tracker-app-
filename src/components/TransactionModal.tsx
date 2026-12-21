import { useEffect, useState, FormEvent } from 'react';
import { X, Loader2 } from 'lucide-react';
import {
  CurrencyCode,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  INVESTMENT_CATEGORIES,
  PaymentMethod,
  Transaction,
  TransactionType,
  VerdictType,
} from '../types';
import { createId, getCurrencySymbol, todayISO, verdictTextClass } from '../lib/format';

interface TransactionModalProps {
  open: boolean;
  initial?: Transaction | null;
  defaultDate?: string;
  currency: CurrencyCode;
  monthlyIncome: number;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
}

const VERDICTS: VerdictType[] = [
  'Good Purchase',
  'Essential Cost',
  'Pause & Review',
  'Money Spent',
];

const PAYMENT_METHODS: PaymentMethod[] = ['Card', 'UPI / Bank', 'Cash', 'Auto-pay'];

function categoriesFor(type: TransactionType): readonly string[] {
  if (type === 'income') return INCOME_CATEGORIES;
  if (type === 'investment') return INVESTMENT_CATEGORIES;
  return EXPENSE_CATEGORIES;
}

export function TransactionModal({
  open,
  initial,
  defaultDate,
  currency,
  monthlyIncome,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [date, setDate] = useState(defaultDate ?? todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Card');
  const [note, setNote] = useState('');
  const [verdict, setVerdict] = useState<VerdictType | ''>('');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setType(initial.type);
      setTitle(initial.title);
      setAmount(String(initial.amount));
      setCategory(initial.category);
      setDate(initial.date);
      setPaymentMethod(initial.paymentMethod);
      setNote(initial.note ?? '');
      setVerdict(initial.verdict ?? '');
      setFeedbackNote(initial.feedbackNote ?? '');
    } else {
      setType('expense');
      setTitle('');
      setAmount('');
      setCategory(EXPENSE_CATEGORIES[0]);
      setDate(defaultDate ?? todayISO());
      setPaymentMethod('Card');
      setNote('');
      setVerdict('');
      setFeedbackNote('');
    }
    setCheckError(null);
    setFormError(null);
  }, [open, initial, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const cats = categoriesFor(nextType);
    if (!cats.includes(category)) {
      setCategory(cats[0]);
    }
    if (nextType === 'investment') {
      setVerdict('Good Purchase');
      setFeedbackNote('Allocated toward long-term wealth building.');
    } else if (nextType === 'income') {
      setVerdict('');
      setFeedbackNote('');
    }
  };

  const handleCheckValue = async () => {
    const parsedAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setCheckError('Enter a title and positive amount before checking value.');
      return;
    }
    setChecking(true);
    setCheckError(null);
    try {
      const resp = await fetch('/api/expenses/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          amount: parsedAmount,
          category,
          type,
          note: note.trim(),
          currency,
          monthlyIncome,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Could not evaluate this entry right now.');
      }
      setVerdict(data.verdict);
      setFeedbackNote(data.shortNote || '');
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Unable to reach advisor.');
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!title.trim()) {
      setFormError('Please enter a short description.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    if (!date) {
      setFormError('Please select a date.');
      return;
    }

    const tx: Transaction = {
      id: initial?.id ?? createId('tx'),
      title: title.trim().slice(0, 100),
      amount: Math.round(parsedAmount * 100) / 100,
      type,
      category,
      date,
      paymentMethod,
      note: note.trim().slice(0, 260) || undefined,
      verdict: type === 'income' ? undefined : verdict || undefined,
      feedbackNote: type === 'income' ? undefined : feedbackNote.trim() || undefined,
      createdAt: initial?.createdAt ?? Date.now(),
    };
    onSave(tx);
    onClose();
  };

  const categories = categoriesFor(type);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/35 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white border border-[#e4e7ec] shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e4e7ec]">
          <h2 id="tx-modal-title" className="text-base font-semibold text-[#0f172a]">
            {initial ? 'Edit entry' : 'Log entry'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-[#667085] hover:text-[#0f172a] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Segmented entry type */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#f1f3f5]">
            {(['expense', 'investment', 'income'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeChange(t)}
                className={`py-2 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  type === t
                    ? 'bg-white text-[#0f172a] shadow-xs'
                    : 'text-[#667085] hover:text-[#0f172a]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="tx-title" className="block text-xs font-medium text-[#344054] mb-1.5">
                Description
              </label>
              <input
                id="tx-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  type === 'income'
                    ? 'e.g., Monthly salary'
                    : type === 'investment'
                    ? 'e.g., Index fund contribution'
                    : 'e.g., Weekly groceries'
                }
                className="w-full h-10 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3]"
                maxLength={100}
              />
            </div>

            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-[#344054] mb-1.5">
                Amount ({getCurrencySymbol(currency)})
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tx-cat" className="block text-xs font-medium text-[#344054] mb-1.5">
                Category
              </label>
              <select
                id="tx-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-2.5 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-[#344054] mb-1.5">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-2.5 text-sm font-mono tabular-nums border border-[#d0d5dd] bg-white text-[#0f172a]"
              />
            </div>

            <div>
              <label htmlFor="tx-method" className="block text-xs font-medium text-[#344054] mb-1.5">
                Payment
              </label>
              <select
                id="tx-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full h-10 px-2.5 text-sm border border-[#d0d5dd] bg-white text-[#0f172a]"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tx-note" className="block text-xs font-medium text-[#344054] mb-1.5">
              Note (optional)
            </label>
            <input
              id="tx-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why you bought it or any useful context"
              className="w-full h-10 px-3 text-sm border border-[#d0d5dd] bg-white text-[#0f172a] placeholder:text-[#98a2b3]"
              maxLength={260}
            />
          </div>

          {type !== 'income' && (
            <div className="pt-4 border-t border-[#e4e7ec] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#344054]">Purchase verdict</span>
                <button
                  type="button"
                  onClick={handleCheckValue}
                  disabled={checking}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0d5c46] hover:text-[#094635] disabled:opacity-50 whitespace-nowrap"
                >
                  {checking && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {checking ? 'Checking...' : 'Get advisor verdict'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {VERDICTS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVerdict(verdict === v ? '' : v)}
                    className={`py-2 px-2 text-xs font-medium border transition-colors whitespace-nowrap ${
                      verdict === v
                        ? 'border-[#0f172a] bg-[#0f172a] text-white'
                        : 'border-[#e4e7ec] bg-white text-[#475467] hover:border-[#d0d5dd] hover:text-[#0f172a]'
                    }`}
                  >
                    {v === 'Essential Cost'
                      ? 'Essential'
                      : v === 'Pause & Review'
                      ? 'Review'
                      : v}
                  </button>
                ))}
              </div>

              {feedbackNote && (
                <p className={`text-xs leading-relaxed ${verdictTextClass(verdict || undefined)}`}>
                  {feedbackNote}
                </p>
              )}
              {checkError && (
                <p className="text-xs text-[#b42318]">{checkError}</p>
              )}
            </div>
          )}

          {formError && (
            <p className="text-xs text-[#b42318]">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#475467] hover:text-[#0f172a] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-[#0d5c46] hover:bg-[#094635] transition-colors whitespace-nowrap"
            >
              {initial ? 'Save changes' : 'Save entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
