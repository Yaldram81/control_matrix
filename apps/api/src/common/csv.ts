/**
 * RFC 4180 CSV serializer & parser with OWASP CSV Formula Injection protection.
 * Cells starting with =, +, -, @, \t, or \r are prefixed with a single quote
 * on export so Excel / Google Sheets cannot execute formulas from untrusted text.
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Parses an RFC 4180 CSV string (supporting quoted fields, embedded commas and
 * newlines, and escaped double quotes) into an array of header-keyed records.
 */
export function parseCsv(input: string, maxRows = 500): Array<Record<string, string>> {
  // Strip optional UTF-8 BOM
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
        if (rows.length > maxRows + 1) {
          throw new Error(`CSV exceeds maximum of ${maxRows} rows per import`);
        }
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) throw new Error('Malformed CSV: unclosed quoted field');
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0]!.map((h) => h.toLowerCase().trim());
  return rows.slice(1).map((r) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) record[h] = r[idx] ?? '';
    });
    return record;
  });
}
