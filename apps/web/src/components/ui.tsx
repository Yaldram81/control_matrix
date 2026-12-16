'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { IconX } from './Icons';

/* ------------------------------------------------------------------ */
/* SVG Radial Progress Gauge (zero inline HTML styles, 100% CSP safe)  */
/* ------------------------------------------------------------------ */

export function RadialGauge({
  value,
  size = 64,
  strokeWidth = 6,
  tone = 'indigo',
  onDark = false,
}: {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose';
  onDark?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  const strokeColor =
    tone === 'emerald' ? '#10b981' : tone === 'amber' ? '#f59e0b' : tone === 'rose' ? '#f43f5e' : '#818cf8';
  const trackColor = onDark ? 'rgba(255,255,255,0.14)' : 'rgba(148,163,184,0.22)';
  const textColor = onDark ? '#ffffff' : 'currentColor';

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${clamped}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="52%"
        dominantBaseline="middle"
        textAnchor="middle"
        fill={textColor}
        fontSize={size >= 68 ? '14' : '11.5'}
        fontWeight="700"
      >
        {clamped}%
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* SVG Risk Severity Donut                                              */
/* ------------------------------------------------------------------ */

export function RiskSeverityDonut({
  counts,
}: {
  counts: { CRITICAL: number; HIGH: number; MEDIUM: number; LOW: number };
}) {
  const total = counts.CRITICAL + counts.HIGH + counts.MEDIUM + counts.LOW;
  const size = 128;
  const strokeWidth = 16;
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;

  const segments = [
    { key: 'CRITICAL', count: counts.CRITICAL, color: '#e11d48', label: 'Critical' },
    { key: 'HIGH', count: counts.HIGH, color: '#ea580c', label: 'High' },
    { key: 'MEDIUM', count: counts.MEDIUM, color: '#d97706', label: 'Medium' },
    { key: 'LOW', count: counts.LOW, color: '#059669', label: 'Low' },
  ];

  let cumulative = 0;

  return (
    <div className="row-between">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Risk distribution">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth={strokeWidth} />
        {total > 0
          ? segments.map((seg) => {
              if (seg.count === 0) return null;
              const frac = seg.count / total;
              const len = frac * c;
              const rot = cumulative * 360 - 90;
              cumulative += frac;
              return (
                <circle
                  key={seg.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${len} ${c - len}`}
                  transform={`rotate(${rot} ${size / 2} ${size / 2})`}
                />
              );
            })
          : null}
        <text x="50%" y="47%" dominantBaseline="middle" textAnchor="middle" fill="currentColor" fontSize="20" fontWeight="800">
          {total}
        </text>
        <text x="50%" y="63%" dominantBaseline="middle" textAnchor="middle" fill="#64748b" fontSize="10" fontWeight="600">
          RISKS
        </text>
      </svg>

      <div className="stack">
        {segments.map((s) => (
          <div key={s.key} className="row-between">
            <span
              className={`badge ${
                s.key === 'CRITICAL'
                  ? 'badge-critical'
                  : s.key === 'HIGH'
                    ? 'badge-high'
                    : s.key === 'MEDIUM'
                      ? 'badge-medium'
                      : 'badge-low'
              }`}
            >
              {s.label}
            </span>
            <strong className="mono">{s.count}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Module Stat Strip & Segmented Tabs & Skeletons                       */
/* ------------------------------------------------------------------ */

export function StatStrip({ items }: { items: Array<{ label: string; value: string | number; sub?: string }> }) {
  return (
    <div className="stat-strip">
      {items.map((item) => (
        <div key={item.label} className="stat-pill-card">
          <div className="kpi-label">{item.label}</div>
          <div className="stat-pill-val">{item.value}</div>
          {item.sub ? <div className="muted">{item.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          className={`seg-btn${active === t.id ? ' seg-btn-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count !== undefined ? <span className="seg-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="stack">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div className="stack">
      <div className="skeleton skeleton-lg" />
      <div className="kpi-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton skeleton-lg" />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Enterprise Toast System                                              */
/* ------------------------------------------------------------------ */

interface ToastItem {
  id: number;
  tone: 'success' | 'error';
  message: string;
}

const ToastContext = createContext<{ notify: (message: string, tone?: 'success' | 'error') => void }>({
  notify: () => undefined,
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      {toasts.length > 0 ? (
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.tone === 'error' ? 'toast-error' : 'toast-success'}`}>
              <span>{t.message}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              >
                <IconX size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
