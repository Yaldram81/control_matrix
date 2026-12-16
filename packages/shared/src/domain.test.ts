import { buildHeatMap, evaluateKriStatus, rate, ratingForScore, riskReduction, riskScore, scoreVendorAssessment } from './scoring';
import { recommendedSampleSize, selectSampleIndices } from './sampling';
import { createControlTestSchema, createRiskSchema, residualIssue } from './schemas';
import { hasPermission } from './permissions';

describe('risk scoring', () => {
  it('multiplies likelihood by impact', () => {
    expect(riskScore(3, 4)).toBe(12);
  });

  it('rejects values off the 1-5 scale', () => {
    expect(() => riskScore(0, 3)).toThrow(RangeError);
    expect(() => riskScore(3, 6)).toThrow(RangeError);
    expect(() => riskScore(2.5, 3)).toThrow(RangeError);
  });

  it.each([
    [1, 'LOW'],
    [4, 'LOW'],
    [5, 'MEDIUM'],
    [9, 'MEDIUM'],
    [10, 'HIGH'],
    [16, 'HIGH'],
    [20, 'CRITICAL'],
    [25, 'CRITICAL'],
  ])('rates score %i as %s', (score, rating) => {
    expect(ratingForScore(score)).toBe(rating);
  });

  it('combines score and rating', () => {
    expect(rate(5, 5)).toEqual({ score: 25, rating: 'CRITICAL' });
  });

  it('computes risk reduction', () => {
    expect(riskReduction(20, 5)).toBe(75);
    expect(riskReduction(20, null)).toBeNull();
  });

  it('builds a 5x5 heat map', () => {
    const map = buildHeatMap([
      { likelihood: 5, impact: 5 },
      { likelihood: 5, impact: 5 },
      { likelihood: 1, impact: 2 },
    ]);
    expect(map[4]![4]).toBe(2);
    expect(map[0]![1]).toBe(1);
    expect(map.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe('risk validation', () => {
  const base = { title: 'Unauthorised payments', category: 'FRAUD', likelihood: 4, impact: 5 };

  it('accepts a valid risk and applies defaults', () => {
    const parsed = createRiskSchema.parse(base);
    expect(parsed.treatment).toBe('MITIGATE');
    expect(parsed.status).toBe('OPEN');
  });

  it('rejects residual risk higher than inherent', () => {
    const r = createRiskSchema.safeParse({ ...base, likelihood: 2, impact: 2, residualLikelihood: 3, residualImpact: 3 });
    expect(r.success).toBe(false);
  });

  it('requires residual values as a pair', () => {
    expect(residualIssue({ likelihood: 4, impact: 4, residualLikelihood: 2 })).toMatch(/together/);
  });

  it('rejects unknown fields (mass-assignment protection)', () => {
    expect(createRiskSchema.safeParse({ ...base, tenantId: 'x' }).success).toBe(false);
  });
});

describe('permissions', () => {
  it('grants admins everything and viewers read-only', () => {
    expect(hasPermission('ADMIN', 'user:manage')).toBe(true);
    expect(hasPermission('VIEWER', 'risk:read')).toBe(true);
    expect(hasPermission('VIEWER', 'risk:write')).toBe(false);
    expect(hasPermission('AUDITOR', 'audit:read')).toBe(true);
    expect(hasPermission('AUDITOR', 'test:review')).toBe(true);
    expect(hasPermission('CONTROL_OWNER', 'evidence:write')).toBe(true);
    expect(hasPermission('RISK_MANAGER', 'audit:read')).toBe(false);
  });
});

describe('control sampling', () => {
  it('calculates AICPA baseline sample sizes capped by population', () => {
    expect(recommendedSampleSize('ANNUALLY', 1)).toBe(1);
    expect(recommendedSampleSize('QUARTERLY', 4)).toBe(2);
    expect(recommendedSampleSize('MONTHLY', 12)).toBe(3);
    expect(recommendedSampleSize('DAILY', 365)).toBe(25);
    expect(recommendedSampleSize('DAILY', 10)).toBe(10);
  });

  it('produces reproducible sorted unique random and systematic samples', () => {
    const a = selectSampleIndices(100, 10, 'RANDOM', 42);
    const b = selectSampleIndices(100, 10, 'RANDOM', 42);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(10);
    expect(a[0]).toBeGreaterThanOrEqual(1);
    expect(a[a.length - 1]).toBeLessThanOrEqual(100);

    const sys = selectSampleIndices(50, 5, 'SYSTEMATIC', 99);
    expect(sys).toHaveLength(5);
    expect(new Set(sys).size).toBe(5);
  });

  it('rejects sampleSize larger than populationSize in schema', () => {
    const res = createControlTestSchema.safeParse({
      controlId: '00000000-0000-4000-8000-000000000001',
      testType: 'TOE',
      periodLabel: '2026-Q4',
      populationSize: 5,
      sampleSize: 10,
    });
    expect(res.success).toBe(false);
  });
});

describe('Phase 2 & 4 scoring helpers', () => {
  it('evaluates KRI RAG thresholds', () => {
    expect(evaluateKriStatus(0, 0, 2)).toBe('GREEN');
    expect(evaluateKriStatus(2, 0, 2)).toBe('AMBER');
    expect(evaluateKriStatus(3, 0, 2)).toBe('RED');
  });

  it('scores vendor assessments inversely to maturity (5x5)', () => {
    expect(
      scoreVendorAssessment({
        securityScore: 5,
        privacyScore: 5,
        resilienceScore: 5,
        complianceScore: 5,
        financialScore: 5,
      }),
    ).toEqual({ riskScore: 1, riskRating: 'LOW' });

    expect(
      scoreVendorAssessment({
        securityScore: 1,
        privacyScore: 1,
        resilienceScore: 2,
        complianceScore: 1,
        financialScore: 2,
      }),
    ).toEqual({ riskScore: 19, riskRating: 'CRITICAL' });
  });
});
