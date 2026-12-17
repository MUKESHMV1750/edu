import React, { useState } from 'react';

/**
 * Circular SVG Progress Ring Card matching Screen 2 & Screen 3.
 */
export function ProgressRingCard({ percentage = 0, title, subtitle, detail, accentColor = '#5B6BF8', onClick }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      onClick={onClick}
      className={`bg-brandSoft/90 border border-indigo-100/80 rounded-2xl p-4 flex items-center justify-between shadow-card ${
        onClick ? 'cursor-pointer hover:border-brand/40 transition-all' : ''
      }`}
    >
      <div className="flex items-center gap-4">
        <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r={radius} fill="none" stroke="#DCE2FF" strokeWidth="5.5" />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={accentColor}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <span className="absolute text-[13px] font-extrabold text-slateDark">{clamped}%</span>
        </div>
        <div>
          <span className="text-[11px] font-bold text-brand uppercase tracking-wider block">{title}</span>
          <span className="text-sm font-extrabold text-slateDark mt-0.5 block">{subtitle}</span>
          {detail && <p className="text-xs text-gray-500 mt-0.5">{detail}</p>}
        </div>
      </div>
    </div>
  );
}

/**
 * Smooth Area Spline Chart matching Screen 3 (Analytics).
 */
export function AreaSplineChart({ title = 'Attendance & Task Trend', points = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(Math.max(0, points.length - 1));
  const safePts = points.length
    ? points
    : [
        { label: 'Mon', value: 78 },
        { label: 'Tue', value: 84 },
        { label: 'Wed', value: 80 },
        { label: 'Thu', value: 88 },
        { label: 'Fri', value: 92 },
      ];

  const width = 320;
  const startX = 36;
  const endX = 300;
  const topY = 16;
  const bottomY = 96;
  const stepX = safePts.length > 1 ? (endX - startX) / (safePts.length - 1) : 0;

  const coords = safePts.map((pt, i) => {
    const val = Math.max(0, Math.min(100, Number(pt.value) || 0));
    return {
      x: Math.round(startX + i * stepX),
      y: Math.round(bottomY - (val / 100) * (bottomY - topY)),
      label: pt.label,
      value: `${val}%`,
    };
  });

  let lineD = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = (p0.x + p1.x) / 2;
    lineD += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const areaD = `${lineD} L ${coords[coords.length - 1].x} ${bottomY} L ${coords[0].x} ${bottomY} Z`;
  const activePt = coords[Math.min(hoveredIdx, coords.length - 1)];

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-extrabold text-sm text-slateDark">{title}</h3>
        <span className="px-2.5 py-0.5 rounded-full bg-brandSoft text-brand text-[10px] font-bold">Live</span>
      </div>
      <div className="w-full h-40">
        <svg viewBox={`0 0 ${width} 122`} className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="sedmsAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5B6BF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#5B6BF8" stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <g className="text-[9px] fill-gray-400">
            <line x1="32" y1={topY} x2="304" y2={topY} stroke="#F1F5F9" strokeWidth="1" />
            <text x="26" y={topY + 3} textAnchor="end">100%</text>
            <line x1="32" y1="56" x2="304" y2="56" stroke="#F1F5F9" strokeWidth="1" />
            <text x="26" y="59" textAnchor="end">50%</text>
            <line x1="32" y1={bottomY} x2="304" y2={bottomY} stroke="#E2E8F0" strokeWidth="1" />
            <text x="26" y={bottomY + 3} textAnchor="end">0%</text>
          </g>
          <path d={areaD} fill="url(#sedmsAreaGrad)" />
          <path d={lineD} fill="none" stroke="#5B6BF8" strokeWidth="2.4" strokeLinecap="round" />
          {coords.map((pt, i) => (
            <g key={i} className="cursor-pointer" onMouseEnter={() => setHoveredIdx(i)}>
              <text x={pt.x} y="114" textAnchor="middle" className="text-[9px] fill-gray-400">{pt.label}</text>
              <circle cx={pt.x} cy={pt.y} r="3.2" fill="#5B6BF8" stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx={pt.x} cy={pt.y} r="12" fill="transparent" />
            </g>
          ))}
          {activePt && (
            <g transform={`translate(${activePt.x}, ${activePt.y})`}>
              <rect x="-20" y="-25" width="40" height="18" rx="6" fill="#131B2E" />
              <text x="0" y="-13" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="700">
                {activePt.value}
              </text>
              <circle cx="0" cy="0" r="4.5" fill="#FFFFFF" stroke="#5B6BF8" strokeWidth="2.4" />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

/**
 * Horizontal Bar / Goal Progress Chart matching Screen 6 & Screen 3.
 */
export function HorizontalBarChart({ title, subtitle, items = [], valueSuffix = '%', colorClass = 'bg-brand', threshold = null }) {
  const maxVal = Math.max(100, ...items.map((i) => Number(i.value) || 0));

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card">
      <div className="mb-4">
        <h3 className="font-extrabold text-sm text-slateDark">{title}</h3>
        {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-gray-400 py-6 text-center">No analytics data available.</p>
      ) : (
        <div className="space-y-3.5">
          {items.map((item, idx) => {
            const val = Number(item.value) || 0;
            const widthPct = Math.min(100, Math.round((val / maxVal) * 100));
            const isBelow = threshold !== null && val < threshold;
            return (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-slateDark truncate pr-2">{item.label}</span>
                  <span className={isBelow ? 'text-rose-500' : 'text-brand'}>
                    {val}{valueSuffix}
                  </span>
                </div>
                <div className="h-2 bg-appBg rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isBelow ? 'bg-rose-500' : colorClass}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const PIE_COLORS = ['#5B6BF8', '#10B981', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6', '#F43F5E', '#14B8A6'];

/**
 * Interactive SVG Donut / Pie Chart Card for analytics breakdowns.
 */
export function PieChartCard({ title, subtitle, items = [], valueSuffix = ' / 40' }) {
  const [activeIdx, setActiveIdx] = useState(null);

  const normalized = items.map((item, idx) => ({
    label: item.label,
    shortLabel: item.shortLabel || item.label,
    value: Math.max(0, Number(item.value) || 0),
    color: PIE_COLORS[idx % PIE_COLORS.length],
  }));

  const positiveItems = normalized.filter((i) => i.value > 0);
  const sum = positiveItems.reduce((acc, i) => acc + i.value, 0);
  const overallAvg = normalized.length
    ? (normalized.reduce((acc, i) => acc + i.value, 0) / normalized.length).toFixed(1)
    : '0';

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  const slices = normalized.map((item) => {
    const fraction = sum > 0 ? item.value / sum : 0;
    const dashLength = fraction * circumference;
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return {
      ...item,
      pct: sum > 0 ? Math.round(fraction * 100) : 0,
      dashArray: `${dashLength} ${circumference}`,
      dashOffset,
    };
  });

  const activeSlice = activeIdx !== null ? slices[activeIdx] : null;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card">
      <div className="flex items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-extrabold text-sm text-slateDark">{title}</h3>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-brandSoft text-brand text-[10px] font-bold">
          Pie Chart
        </span>
      </div>

      {normalized.length === 0 ? (
        <p className="text-xs text-gray-400 py-8 text-center">No analytics data available.</p>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
              <circle cx="80" cy="80" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="24" />
              {sum > 0 &&
                slices.map((slice, idx) => (
                  <circle
                    key={idx}
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={activeIdx === idx ? 28 : 24}
                    strokeDasharray={slice.dashArray}
                    strokeDashoffset={slice.dashOffset}
                    className="cursor-pointer transition-all duration-300"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseLeave={() => setActiveIdx(null)}
                  />
                ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 truncate max-w-[90px]">
                {activeSlice ? activeSlice.shortLabel : 'Overall Avg'}
              </span>
              <span className="text-base font-extrabold text-slateDark leading-tight mt-0.5">
                {activeSlice ? activeSlice.value : overallAvg}
              </span>
              <span className="text-[10px] font-semibold text-brand">{valueSuffix.trim()}</span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2 max-h-48 overflow-y-auto">
            {slices.map((slice, idx) => (
              <div
                key={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                  activeIdx === idx ? 'bg-brandSoft/70 border-brand/30' : 'bg-appBg border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="font-bold text-slateDark truncate">{slice.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-extrabold text-slateDark">
                    {slice.value}{valueSuffix}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold text-gray-500">
                    {slice.pct}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
