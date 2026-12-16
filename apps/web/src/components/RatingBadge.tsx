import type { Rating } from '@controlmatrix/shared';

const RATING_CLASS: Record<Rating, string> = {
  LOW: 'badge-low',
  MEDIUM: 'badge-medium',
  HIGH: 'badge-high',
  CRITICAL: 'badge-critical',
};

export function RatingBadge({ rating, score }: { rating: Rating | null; score: number | null }) {
  if (!rating || score === null) {
    return <span className="badge badge-neutral">Not assessed</span>;
  }
  return (
    <span className={`badge ${RATING_CLASS[rating]}`}>
      {score} · {rating}
    </span>
  );
}
