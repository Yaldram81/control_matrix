import { BadRequestException } from '@nestjs/common';
import * as path from 'node:path';
import {
  resolveSafeStoragePath,
  sanitizeDisplayFilename,
  validateEvidenceFile,
} from './file-validator';

describe('evidence file validator', () => {
  it('accepts a valid PDF with matching magic bytes', () => {
    const res = validateEvidenceFile('SOX_Walkthrough.pdf', Buffer.from('%PDF-1.7\n1 0 obj\n'));
    expect(res.mimeType).toBe('application/pdf');
    expect(res.sanitizedOriginalName).toBe('SOX_Walkthrough.pdf');
  });

  it('accepts a valid PNG with matching magic bytes', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const res = validateEvidenceFile('screenshot.png', png);
    expect(res.mimeType).toBe('image/png');
  });

  it('rejects a spoofed PDF (wrong magic bytes)', () => {
    expect(() => validateEvidenceFile('fake.pdf', Buffer.from('<html><script>alert(1)</script></html>'))).toThrow(
      BadRequestException,
    );
  });

  it('rejects disallowed file extensions', () => {
    expect(() => validateEvidenceFile('payload.exe', Buffer.from('MZ...'))).toThrow(BadRequestException);
    expect(() => validateEvidenceFile('xss.svg', Buffer.from('<svg></svg>'))).toThrow(BadRequestException);
    expect(() => validateEvidenceFile('page.html', Buffer.from('<h1>hi</h1>'))).toThrow(BadRequestException);
  });

  it('rejects binary bytes disguised as CSV', () => {
    expect(() => validateEvidenceFile('bad.csv', Buffer.from([0x61, 0x00, 0x62]))).toThrow(BadRequestException);
  });

  it('strips Windows and POSIX path traversal from display filenames', () => {
    expect(sanitizeDisplayFilename('..\\..\\etc\\passwd.txt')).toBe('passwd.txt');
    expect(sanitizeDisplayFilename('../../secret/report.pdf')).toBe('report.pdf');
  });

  it('enforces strict storage sandbox path boundaries', () => {
    const root = path.resolve('/tmp/cm-storage');
    const validKey = '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222';
    const resolved = resolveSafeStoragePath(root, validKey);
    expect(resolved.startsWith(root + path.sep)).toBe(true);
    expect(() => resolveSafeStoragePath(root, '../escape/file')).toThrow(BadRequestException);
  });
});
