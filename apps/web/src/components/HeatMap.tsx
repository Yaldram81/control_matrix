import { ratingForScore } from '@controlmatrix/shared';

const CELL_CLASS = {
  LOW: 'hm-low',
  MEDIUM: 'hm-medium',
  HIGH: 'hm-high',
  CRITICAL: 'hm-critical',
} as const;

/** 5x5 likelihood (y-axis, 5 top -> 1 bottom) x impact (x-axis, 1 left -> 5 right). */
export function HeatMap({ title, matrix }: { title: string; matrix: number[][] }) {
  const rows = [5, 4, 3, 2, 1];
  const cols = [1, 2, 3, 4, 5];

  return (
    <div className="card">
      <h2 className="card-title">{title}</h2>
      <div className="heatmap-wrap">
        <div className="heatmap-ylabel">Likelihood (1–5)</div>
        <div className="heatmap-grid" role="grid" aria-label={title}>
          {rows.map((likelihood) =>
            cols.map((impact) => {
              const count = matrix[likelihood - 1]?.[impact - 1] ?? 0;
              const rating = ratingForScore(likelihood * impact);
              return (
                <div
                  key={`${likelihood}-${impact}`}
                  role="gridcell"
                  title={`Likelihood ${likelihood}, Impact ${impact} (${rating}): ${count} risk(s)`}
                  className={`heatmap-cell ${CELL_CLASS[rating]}${count === 0 ? ' heatmap-cell-empty' : ''}`}
                >
                  {count > 0 ? count : '·'}
                </div>
              );
            }),
          )}
        </div>
        <div className="heatmap-xlabel">Impact (1–5)</div>
      </div>
    </div>
  );
}
