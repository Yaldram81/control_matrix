import { buildHeatMap, rate, ratingForScore, riskReduction, riskScore } from './scoring';
import { createRiskSchema, residualIssue } from './schemas';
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
    expect(hasPermission('RISK_MANAGER', 'audit:read')).toBe(false);
  });
});
