import type { ControlFrequency, SamplingMethod } from './enums';

/**
 * AICPA-aligned baseline sample size table by control frequency.
 * Returns recommended sample count capped by the actual population size.
 */
const FREQUENCY_SAMPLE_SIZES: Record<ControlFrequency, number> = {
  ANNUALLY: 1,
  QUARTERLY: 2,
  MONTHLY: 3,
  WEEKLY: 5,
  DAILY: 25,
  CONTINUOUS: 25,
  AD_HOC: 5,
};

export function recommendedSampleSize(frequency: ControlFrequency, populationSize: number): number {
  if (!Number.isInteger(populationSize) || populationSize < 1) {
    throw new RangeError('populationSize must be a positive integer');
  }
  const baseline = FREQUENCY_SAMPLE_SIZES[frequency];
  return Math.min(baseline, populationSize);
}

/** Deterministic PRNG (Mulberry32) so audit sample selections are 100% reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Selects sorted 1-based item indices from [1..populationSize] without replacement.
 * RANDOM & HAPHAZARD use deterministic Fisher-Yates shuffle with `seed`.
 * SYSTEMATIC picks evenly spaced items from a seeded random start.
 * JUDGMENTAL returns [1..sampleSize] as placeholders for auditor-specified references.
 */
export function selectSampleIndices(
  populationSize: number,
  sampleSize: number,
  method: SamplingMethod,
  seed: number,
): number[] {
  if (!Number.isInteger(populationSize) || populationSize < 1) {
    throw new RangeError('populationSize must be a positive integer');
  }
  if (!Number.isInteger(sampleSize) || sampleSize < 1 || sampleSize > populationSize) {
    throw new RangeError('sampleSize must be between 1 and populationSize');
  }

  if (method === 'JUDGMENTAL') {
    return Array.from({ length: sampleSize }, (_, i) => i + 1);
  }

  const rand = mulberry32(seed);

  if (method === 'SYSTEMATIC') {
    const interval = populationSize / sampleSize;
    const start = rand() * interval;
    const picked = new Set<number>();
    for (let i = 0; i < sampleSize; i++) {
      let idx = Math.floor(start + i * interval) + 1;
      if (idx > populationSize) idx = populationSize;
      while (picked.has(idx) && idx < populationSize) idx += 1;
      while (picked.has(idx) && idx > 1) idx -= 1;
      picked.add(idx);
    }
    return [...picked].sort((a, b) => a - b);
  }

  // Partial Fisher-Yates for RANDOM / HAPHAZARD
  const pool = Array.from({ length: populationSize }, (_, i) => i + 1);
  for (let i = 0; i < sampleSize; i++) {
    const j = i + Math.floor(rand() * (populationSize - i));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }
  return pool.slice(0, sampleSize).sort((a, b) => a - b);
}
