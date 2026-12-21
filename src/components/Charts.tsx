import { useState } from 'react';
import { CurrencyCode } from '../types';
import { formatCurrency } from '../lib/format';

export interface CategoryBarDatum {
  category: string;
  spent: number;
  budget: number;
}

export function SpendMixChart({
  data,
  currency,
  onSelectCategory,
}: {
  data: CategoryBarDatum[];
  currency: CurrencyCode;
  onSelectCategory?: (category: string) => void;
}) {
  if (data.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-[#667085]">
        No spending logged for this month yet.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => Math.max(d.spent, d.budget || 0)), 1);

  return (
    <div className="space-y-4">
      {data.map((item) => {
        const spentPct = Math.min(100, (item.spent / maxVal) * 100);
        const budgetPct = item.budget > 0 ? Math.min(100, (item.budget / maxVal) * 100) : 0;
        const isOver = item.budget > 0 && item.spent > item.budget;
        const isNear = !isOver && item.budget > 0 && item.spent >= item.budget * 0.85;
        const barColor = isOver
          ? 'bg-[#b42318]'
          : isNear
          ? 'bg-[#a15c07]'
          : 'bg-[#0d5c46]';

        return (
          <button
            key={item.category}
            type="button"
            onClick={() => onSelectCategory?.(item.category)}
            className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-[#0d5c46] rounded-sm"
          >
            <div className="flex items-baseline justify-between gap-4 mb-1.5">
              <span className="text-sm font-medium text-[#0f172a] group-hover:text-[#0d5c46] transition-colors truncate">
                {item.category}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#475467] whitespace-nowrap shrink-0">
                <strong className={isOver ? 'text-[#b42318]' : 'text-[#0f172a]'}>
                  {formatCurrency(item.spent, currency)}
                </strong>
                {item.budget > 0 && (
                  <span className="text-[#667085]">
                    {' '}
                    / {formatCurrency(item.budget, currency)}
                  </span>
                )}
              </span>
            </div>
            <div className="relative h-2 w-full bg-[#eef0f3] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${barColor}`}
                style={{ width: `${spentPct}%` }}
              />
              {budgetPct > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-px bg-[#0f172a]/35"
                  style={{ left: `${budgetPct}%` }}
                  aria-hidden="true"
                />
              )}
            </div>
            {isOver && (
              <p className="mt-1 text-[12px] text-[#b42318]">
                Over budget by {formatCurrency(item.spent - item.budget, currency)}
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface VerdictSlice {
  label: string;
  amount: number;
  count: number;
  color: string;
  textColor: string;
}

export function VerdictDistributionBar({
  slices,
  total,
  currency,
}: {
  slices: VerdictSlice[];
  total: number;
  currency: CurrencyCode;
}) {
  if (total <= 0) {
    return (
      <div className="py-6 text-sm text-[#667085]">
        Log everyday expenses to see how much builds value versus just gets spent.
      </div>
    );
  }

  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden bg-[#eef0f3]">
        {slices
          .filter((s) => s.amount > 0)
          .map((s) => (
            <div
              key={s.label}
              className="h-full transition-all duration-300"
              style={{
                width: `${(s.amount / total) * 100}%`,
                backgroundColor: s.color,
              }}
              title={`${s.label}: ${formatCurrency(s.amount, currency)}`}
            />
          ))}
      </div>

      <div className="mt-5 divide-y divide-[#e4e7ec]">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((s.amount / total) * 100) : 0;
          return (
            <div key={s.label} className="flex items-center justify-between gap-4 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="inline-block w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: s.color }}
                  aria-hidden="true"
                />
                <span className={`text-sm font-medium truncate ${s.textColor}`}>
                  {s.label}
                </span>
                <span className="text-xs text-[#667085] whitespace-nowrap">
                  · {s.count} {s.count === 1 ? 'item' : 'items'}
                </span>
              </div>
              <div className="flex items-baseline gap-3 shrink-0 font-mono tabular-nums">
                <span className="text-sm font-medium text-[#0f172a]">
                  {formatCurrency(s.amount, currency)}
                </span>
                <span className="text-xs text-[#667085] w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface CompoundPoint {
  year: number;
  contributed: number;
  total: number;
}

export function CompoundGrowthChart({
  points,
  currency,
}: {
  points: CompoundPoint[];
  currency: CurrencyCode;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (points.length < 2) return null;

  const width = 640;
  const height = 240;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const maxY = Math.max(...points.map((p) => p.total), 100);
  const niceMaxY = Math.ceil(maxY / 1000) * 1000 || maxY;

  const xAt = (idx: number) => padLeft + (idx / (points.length - 1)) * innerW;
  const yAt = (val: number) => padTop + innerH - (val / niceMaxY) * innerH;

  const totalLine = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.total).toFixed(1)}`)
    .join(' ');
  const totalArea = `${totalLine} L ${xAt(points.length - 1).toFixed(1)} ${(
    padTop + innerH
  ).toFixed(1)} L ${padLeft} ${(padTop + innerH).toFixed(1)} Z`;

  const contribLine = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.contributed).toFixed(1)}`)
    .join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => niceMaxY * t);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];
  const activeX = hoveredIdx !== null ? xAt(hoveredIdx) : xAt(points.length - 1);

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
        <div className="flex items-center gap-5 text-xs text-[#475467]">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-[#0d5c46]" aria-hidden="true" />
            Projected value (invested)
          </span>
          <span className="inline-flex items-center gap-2">
            <span
              className="inline-block w-3 h-0.5 border-t border-dashed border-[#667085]"
              aria-hidden="true"
            />
            Total contributed
          </span>
        </div>
        <div className="text-xs font-mono tabular-nums text-[#475467]">
          Year {activePoint.year}:{' '}
          <strong className="text-[#0d5c46]">
            {formatCurrency(activePoint.total, currency)}
          </strong>{' '}
          <span className="text-[#667085]">
            (+{formatCurrency(Math.max(0, activePoint.total - activePoint.contributed), currency)}{' '}
            growth)
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Compound investment growth projection chart"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {yTicks.map((tick) => {
          const y = yAt(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#e4e7ec"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#667085] text-[10px]"
                style={{ fontFamily: 'IBM Plex Mono, monospace' }}
              >
                {formatCurrency(tick, currency, { compact: true, decimals: 0 })}
              </text>
            </g>
          );
        })}

        <path d={totalArea} fill="#0d5c46" fillOpacity="0.08" />
        <path
          d={contribLine}
          fill="none"
          stroke="#667085"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <path d={totalLine} fill="none" stroke="#0d5c46" strokeWidth="2.2" />

        {hoveredIdx !== null && (
          <line
            x1={activeX}
            x2={activeX}
            y1={padTop}
            y2={padTop + innerH}
            stroke="#0d5c46"
            strokeWidth="1"
            strokeOpacity="0.35"
          />
        )}

        {points.map((p, i) => {
          const showLabel =
            points.length <= 11 || i === 0 || i === points.length - 1 || i % Math.ceil((points.length - 1) / 5) === 0;
          const x = xAt(i);
          return (
            <g key={p.year}>
              {showLabel && (
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#667085] text-[10px]"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                >
                  Y{p.year}
                </text>
              )}
              {(hoveredIdx === i || i === points.length - 1) && (
                <circle
                  cx={x}
                  cy={yAt(p.total)}
                  r="4"
                  fill="#0d5c46"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              )}
              <rect
                x={x - innerW / points.length / 2}
                y={padTop}
                width={innerW / points.length}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(i)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface MonthlyCashFlowDatum {
  label: string;
  income: number;
  spent: number;
  invested: number;
}

export function CashFlowCompareChart({
  data,
  currency,
}: {
  data: MonthlyCashFlowDatum[];
  currency: CurrencyCode;
}) {
  const maxVal = Math.max(
    ...data.flatMap((d) => [d.income, d.spent, d.invested]),
    100
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-5 text-xs text-[#475467]">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 bg-[#0f172a]" aria-hidden="true" />
          Income
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 bg-[#98a2b3]" aria-hidden="true" />
          Everyday spend
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 bg-[#0d5c46]" aria-hidden="true" />
          Invested
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 gap-6">
        {data.map((m) => (
          <div key={m.label} className="space-y-2">
            <div className="text-xs font-medium text-[#475467]">{m.label}</div>
            <div className="flex items-end gap-2.5 h-28 border-b border-[#e4e7ec] pb-0.5">
              {[
                { key: 'income', value: m.income, color: '#0f172a', name: 'Income' },
                { key: 'spent', value: m.spent, color: '#98a2b3', name: 'Spent' },
                { key: 'invested', value: m.invested, color: '#0d5c46', name: 'Invested' },
              ].map((bar) => (
                <div key={bar.key} className="flex-1 flex flex-col items-center justify-end h-full">
                  <span className="text-[10px] font-mono tabular-nums text-[#667085] mb-1">
                    {formatCurrency(bar.value, currency, { compact: true, decimals: 0 })}
                  </span>
                  <div
                    className="w-full max-w-[36px] transition-all duration-300"
                    style={{
                      height: `${Math.max(4, (bar.value / maxVal) * 84)}%`,
                      backgroundColor: bar.color,
                    }}
                    title={`${m.label} ${bar.name}: ${formatCurrency(bar.value, currency)}`}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
