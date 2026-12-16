'use client';

import { Fragment, useState } from 'react';
import { ratingForScore } from '@controlmatrix/shared';

const CELL_CLASS = {
  LOW: 'hm-low',
  MEDIUM: 'hm-medium',
  HIGH: 'hm-high',
  CRITICAL: 'hm-critical',
} as const;

const LIKELIHOOD_LABELS: Record<number, string> = {
  5: '5 · Certain',
  4: '4 · Likely',
  3: '3 · Possible',
  2: '2 · Unlikely',
  1: '1 · Rare',
};

const IMPACT_LABELS: Record<number, string> = {
  1: '1 · Negl.',
  2: '2 · Minor',
  3: '3 · Mod.',
  4: '4 · Major',
  5: '5 · Severe',
};

/** Interactive 5x5 likelihood x impact matrix with coordinate inspector. */
export function HeatMap({ title, subtitle, matrix }: { title: string; subtitle?: string; matrix: number[][] }) {
  const rows = [5, 4, 3, 2, 1];
  const cols = [1, 2, 3, 4, 5];
  const [selected, setSelected] = useState<{ l: number; i: number } | null>(null);

  const totalRisks = matrix.flat().reduce((acc, n) => acc + n, 0);
  const inspected = selected
    ? {
        l: selected.l,
        i: selected.i,
        score: selected.l * selected.i,
        rating: ratingForScore(selected.l * selected.i),
        count: matrix[selected.l - 1]?.[selected.i - 1] ?? 0,
      }
    : null;

  return (
    <div className="card">
      <div className="row-between toolbar">
        <div>
          <h2 className="card-title">{title}</h2>
          {subtitle ? <div className="muted">{subtitle}</div> : null}
        </div>
        <span className="badge badge-neutral">{totalRisks} mapped</span>
      </div>

      <div className="heatmap-layout">
        <div className="heatmap-matrix" role="grid" aria-label={title}>
          {rows.map((likelihood) => (
            <Fragment key={likelihood}>
              <div className="heatmap-axis-tick">{LIKELIHOOD_LABELS[likelihood]}</div>
              {cols.map((impact) => {
                const count = matrix[likelihood - 1]?.[impact - 1] ?? 0;
                const rating = ratingForScore(likelihood * impact);
                const isSelected = selected?.l === likelihood && selected?.i === impact;
                return (
                  <button
                    key={`${likelihood}-${impact}`}
                    type="button"
                    role="gridcell"
                    onClick={() => setSelected({ l: likelihood, i: impact })}
                    onMouseEnter={() => setSelected({ l: likelihood, i: impact })}
                    title={`L${likelihood} × I${impact} = ${likelihood * impact} (${rating}): ${count} risk(s)`}
                    className={`heatmap-cell ${CELL_CLASS[rating]}${count === 0 ? ' heatmap-cell-empty' : ''}${
                      isSelected ? ' heatmap-cell-selected' : ''
                    }`}
                  >
                    {count > 0 ? count : '·'}
                  </button>
                );
              })}
            </Fragment>
          ))}
          <div />
          {cols.map((impact) => (
            <div key={impact} className="heatmap-col-tick">
              {IMPACT_LABELS[impact]}
            </div>
          ))}
        </div>

        <div className="heatmap-inspector">
          {inspected ? (
            <>
              <span>
                Cell <strong>L{inspected.l} × I{inspected.i}</strong> — Score <strong>{inspected.score}/25</strong> ({inspected.rating})
              </span>
              <strong>{inspected.count} risk(s)</strong>
            </>
          ) : (
            <span>Hover or select any matrix cell to inspect risk concentration</span>
          )}
        </div>
      </div>
    </div>
  );
}
