import { CurrencyCode, Transaction, VerdictType } from '../types';

const CURRENCY_CONFIG: Record<CurrencyCode, { locale: string; symbol: string }> = {
  USD: { locale: 'en-US', symbol: '$' },
  INR: { locale: 'en-IN', symbol: '₹' },
  EUR: { locale: 'de-DE', symbol: '€' },
  GBP: { locale: 'en-GB', symbol: '£' },
};

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'INR',
  opts?: { compact?: boolean; decimals?: number }
): string {
  const { locale } = CURRENCY_CONFIG[currency] ?? CURRENCY_CONFIG.INR;
  const abs = Math.abs(amount);
  const decimals = opts?.decimals ?? (abs >= 1000 && opts?.compact ? 0 : abs % 1 === 0 ? 0 : 2);
  const formatted = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: opts?.compact && abs >= 10000 ? 'compact' : 'standard',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
  return formatted;
}

export function getCurrencySymbol(currency: CurrencyCode): string {
  return CURRENCY_CONFIG[currency]?.symbol ?? '₹';
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const date = new Date(Date.UTC(y, m - 1, 1));
  return date.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function computeMonthlyCompoundSeries(
  monthlyContribution: number,
  annualReturnPct: number,
  years: number,
  startingBalance = 0
): Array<{ year: number; contributed: number; total: number }> {
  const r = annualReturnPct / 100 / 12;
  const points: Array<{ year: number; contributed: number; total: number }> = [];
  let balance = startingBalance;
  let contributed = startingBalance;
  points.push({ year: 0, contributed: Math.round(contributed), total: Math.round(balance) });
  for (let year = 1; year <= years; year++) {
    for (let month = 0; month < 12; month++) {
      balance = balance * (1 + r) + monthlyContribution;
      contributed += monthlyContribution;
    }
    points.push({
      year,
      contributed: Math.round(contributed),
      total: Math.round(balance),
    });
  }
  return points;
}

export function verdictTextClass(verdict?: VerdictType): string {
  switch (verdict) {
    case 'Good Purchase':
      return 'text-[#0d5c46]';
    case 'Essential Cost':
      return 'text-[#344054]';
    case 'Pause & Review':
      return 'text-[#a15c07]';
    case 'Money Spent':
      return 'text-[#b42318]';
    default:
      return 'text-[#667085]';
  }
}

export function verdictShortLabel(verdict?: VerdictType): string {
  switch (verdict) {
    case 'Good Purchase':
      return 'Good purchase';
    case 'Essential Cost':
      return 'Essential';
    case 'Pause & Review':
      return 'Review spend';
    case 'Money Spent':
      return 'Money spent';
    default:
      return 'Unreviewed';
  }
}

export function exportTransactionsCsv(transactions: Transaction[], currency: CurrencyCode): void {
  const headers = ['Date', 'Title', 'Type', 'Category', 'Amount', 'Currency', 'Payment Method', 'Verdict', 'Note'];
  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const rows = transactions.map((t) =>
    [
      t.date,
      t.title,
      t.type,
      t.category,
      t.amount.toFixed(2),
      currency,
      t.paymentMethod,
      t.verdict ?? '',
      t.note ?? t.feedbackNote ?? '',
    ]
      .map(escape)
      .join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ledgerwise-expenses-${todayISO()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
