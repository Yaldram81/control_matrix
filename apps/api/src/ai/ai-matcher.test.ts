import { buildControlDraft, rankFrameworkMappings } from './ai-matcher';

describe('Responsible-AI GRC matcher & drafter', () => {
  it('ranks relevant compliance requirements with confidence scores', () => {
    const suggestions = rankFrameworkMappings('Quarterly privileged IAM user access review and deprovisioning', [
      { id: '1', code: 'A.8.2', title: 'Privileged access rights', frameworkCode: 'ISO27001-2022', frameworkName: 'ISO 27001' },
      { id: '2', code: 'A.8.13', title: 'Information backup', frameworkCode: 'ISO27001-2022', frameworkName: 'ISO 27001' },
      { id: '3', code: 'CC6.3', title: 'Role-based access and removal', frameworkCode: 'SOC2-TSC', frameworkName: 'SOC 2' },
    ]);
    expect(suggestions.length).toBe(2);
    expect(suggestions.map((s) => s.requirementCode)).toEqual(expect.arrayContaining(['A.8.2', 'CC6.3']));
    expect(suggestions[0]!.confidencePct).toBeGreaterThanOrEqual(50);
  });

  it('drafts tailored control & test procedures labelled aiGenerated', () => {
    const draft = buildControlDraft('Unapproved code deployed to financial ERP production', 'IT');
    expect(draft.aiGenerated).toBe(true);
    expect(draft.recommendedNature).toBe('AUTOMATED');
    expect(draft.testOfEffectivenessProcedure).toMatch(/CAB|deployment/i);
  });
});
