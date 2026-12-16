import { BadRequestException } from '@nestjs/common';
import * as path from 'node:path';

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // 10 MiB

export interface ValidatedEvidenceFile {
  sanitizedOriginalName: string;
  extension: string;
  mimeType: string;
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.csv', '.txt']);

function startsWithBytes(buf: Buffer, sig: number[]): boolean {
  if (buf.length < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) return false;
  }
  return true;
}

/** Checks that a text buffer is valid UTF-8 with no NUL bytes or binary control characters. */
function isSafePlainText(buf: Buffer): boolean {
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i]!;
    if (b === 0) return false;
    // Disallow non-whitespace ASCII control chars (allow \t, \n, \r).
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) return false;
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
}

/** Strips path components and unsafe header characters from an uploaded filename. */
export function sanitizeDisplayFilename(rawName: string): string {
  // Normalize Windows backslashes before path.basename so cross-platform traversal is stripped.
  const base = path.basename(rawName.replace(/\\/g, '/'));
  const cleaned = base.replace(/[\r\n"\\/:*?<>|\x00-\x1f]/g, '_').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new BadRequestException('Invalid filename');
  }
  return cleaned.slice(0, 200);
}

/**
 * Validates file size, extension allow-list, and actual binary magic bytes.
 * Never trusts client-supplied Content-Type headers.
 *
 * TODO(security): integrate sandboxed malware scanning (e.g. ClamAV / VirusTotal API)
 * and Content Disarm & Reconstruction (CDR) for PDFs before persisting.
 */
export function validateEvidenceFile(rawName: string, buffer: Buffer): ValidatedEvidenceFile {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('Uploaded file is empty');
  }
  if (buffer.length > MAX_EVIDENCE_BYTES) {
    throw new BadRequestException(`File exceeds maximum size of ${MAX_EVIDENCE_BYTES / (1024 * 1024)} MB`);
  }

  const sanitizedOriginalName = sanitizeDisplayFilename(rawName);
  const extension = path.extname(sanitizedOriginalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new BadRequestException('Unsupported file type. Allowed: PDF, PNG, JPEG, CSV, TXT');
  }

  if (extension === '.pdf') {
    if (!startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
      throw new BadRequestException('File content does not match a valid PDF document');
    }
    return { sanitizedOriginalName, extension, mimeType: 'application/pdf' };
  }

  if (extension === '.png') {
    if (!startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      throw new BadRequestException('File content does not match a valid PNG image');
    }
    return { sanitizedOriginalName, extension, mimeType: 'image/png' };
  }

  if (extension === '.jpg' || extension === '.jpeg') {
    if (!startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
      throw new BadRequestException('File content does not match a valid JPEG image');
    }
    return { sanitizedOriginalName, extension, mimeType: 'image/jpeg' };
  }

  // CSV / TXT
  if (!isSafePlainText(buffer)) {
    throw new BadRequestException('Text/CSV file contains invalid UTF-8 or binary bytes');
  }
  return {
    sanitizedOriginalName,
    extension,
    mimeType: extension === '.csv' ? 'text/csv; charset=utf-8' : 'text/plain; charset=utf-8',
  };
}

/**
 * Resolves a storage key safely inside `rootDir`, enforcing a trailing path separator
 * to prevent partial directory-prefix bypasses (e.g. /storage-evil matching /storage).
 */
export function resolveSafeStoragePath(rootDir: string, storageKey: string): string {
  const safeBase = path.resolve(rootDir);
  if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/i.test(storageKey)) {
    throw new BadRequestException('Invalid storage key');
  }
  const resolved = path.resolve(safeBase, storageKey);
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new BadRequestException('Storage path escapes sandbox directory');
  }
  return resolved;
}
