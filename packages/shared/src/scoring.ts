/**
 * Risk scoring on a 5x5 likelihood x impact matrix.
 * Thresholds are intentionally centralised so they can later become tenant-configurable.
 */

import type { KriStatus } from './enums';

export const SCALE_MIN = 1;
export const SCALE_MAX = 5;

export const RATINGS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type Rating = (typeof RATINGS)[number];

export function assertOnScale(value: number, label = 'value'): void {
  if (!Number.isInteger(value) || value < SCALE_MIN || value > SCALE_MAX) {
    throw new RangeError(`${label} must be an integer between ${SCALE_MIN} and ${SCALE_MAX}`);
  }
}

export function riskScore(likelihood: number, impact: number): number {
  assertOnScale(likelihood, 'likelihood');
  assertOnScale(impact, 'impact');
  return likelihood * impact;
}

export function ratingForScore(score: number): Rating {
  if (!Number.isInteger(score) || score < 1 || score > SCALE_MAX * SCALE_MAX) {
    throw new RangeError(`score must be an integer between 1 and ${SCALE_MAX * SCALE_MAX}`);
  }
  if (score <= 4) return 'LOW';
  if (score <= 9) return 'MEDIUM';
  if (score <= 16) return 'HIGH';
  return 'CRITICAL';
}

export function rate(likelihood: number, impact: number): { score: number; rating: Rating } {
  const score = riskScore(likelihood, impact);
  return { score, rating: ratingForScore(score) };
}

/**
 * Percentage reduction from inherent to residual risk; a simple proxy for
 * aggregate control effectiveness. Returns null when no residual assessment exists.
 */
export function riskReduction(inherentScore: number, residualScore: number | null): number | null {
  if (residualScore === null) return null;
  if (inherentScore <= 0) return 0;
  return Math.round(((inherentScore - residualScore) / inherentScore) * 100);
}

export type HeatMap = number[][]; // [likelihood-1][impact-1] -> count

export function buildHeatMap(points: Array<{ likelihood: number; impact: number }>): HeatMap {
  const grid: HeatMap = Array.from({ length: SCALE_MAX }, () => Array<number>(SCALE_MAX).fill(0));
  for (const p of points) {
    assertOnScale(p.likelihood, 'likelihood');
    assertOnScale(p.impact, 'impact');
    const row = grid[p.likelihood - 1]!;
    row[p.impact - 1] = (row[p.impact - 1] ?? 0) + 1;
  }
  return grid;
}

/** Evaluates a KRI metric value against Green/Amber thresholds (lower is healthier). */
export function evaluateKriStatus(value: number, greenMax: number, amberMax: number): KriStatus {
  if (value <= greenMax) return 'GREEN';
  if (value <= amberMax) return 'AMBER';
  return 'RED';
}

/**
 * Computes a vendor risk score (1-25) from 5 domain maturity scores (each 1=weak .. 5=strong).
 * Higher maturity lowers risk: riskScore = 26 - sum(5 domain scores).
 */
export function scoreVendorAssessment(domains: {
  securityScore: number;
  privacyScore: number;
  resilienceScore: number;
  complianceScore: number;
  financialScore: number;
}): { riskScore: number; riskRating: Rating } {
  const values = [
    domains.securityScore,
    domains.privacyScore,
    domains.resilienceScore,
    domains.complianceScore,
    domains.financialScore,
  ];
  for (const v of values) assertOnScale(v, 'domainScore');
  const sum = values.reduce((a, b) => a + b, 0); // 5..25
  const riskScoreVal = Math.min(25, Math.max(1, 26 - sum));
  return { riskScore: riskScoreVal, riskRating: ratingForScore(riskScoreVal) };
}
