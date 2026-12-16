import { escapeCsvCell, parseCsv, toCsv } from './csv';

describe('CSV utility & formula-injection protection', () => {
  it('neutralizes spreadsheet formula prefixes', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(escapeCsvCell('+SUM(1,2)')).toBe(`"'+SUM(1,2)"`);
    expect(escapeCsvCell('-2+3')).toBe(`'-2+3`);
    expect(escapeCsvCell('@HYPERLINK("http://evil")')).toBe(`"'@HYPERLINK(""http://evil"")"`);
  });

  it('escapes commas, quotes, and newlines per RFC 4180', () => {
    const csv = toCsv(['Ref', 'Title'], [['R-0001', 'Fraud, "Wire"\nReview']]);
    expect(csv).toBe('Ref,Title\r\nR-0001,"Fraud, ""Wire""\nReview"\r\n');
  });

  it('parses RFC 4180 CSV with BOM, quotes, and embedded commas', () => {
    const raw = '\uFEFFTitle,Category,Likelihood,Impact\r\n"Access, Priv",IT,4,5\r\n"Wire ""Manual""",FRAUD,3,4\r\n';
    const parsed = parseCsv(raw);
    expect(parsed).toEqual([
      { title: 'Access, Priv', category: 'IT', likelihood: '4', impact: '5' },
      { title: 'Wire "Manual"', category: 'FRAUD', likelihood: '3', impact: '4' },
    ]);
  });

  it('rejects unclosed quotes and oversized row counts', () => {
    expect(() => parseCsv('a,b\n"unclosed,1')).toThrow(/unclosed/);
    const big = ['a', ...Array.from({ length: 12 }, (_, i) => String(i))].join('\n');
    expect(() => parseCsv(big, 10)).toThrow(/maximum of 10/);
  });
});
