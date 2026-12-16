import { BadRequestException } from '@nestjs/common';
import { assertStrongPassword, hashPassword, verifyPassword } from './password';

describe('password policy', () => {
  it('rejects common and context-derived passwords', () => {
    expect(() => assertStrongPassword('password1234')).toThrow(BadRequestException);
    expect(() => assertStrongPassword('acmecorp2026!', ['acmecorp'])).toThrow(BadRequestException);
  });

  it('accepts a long passphrase', () => {
    expect(() => assertStrongPassword('violet-harbor-tractor-57-quietly')).not.toThrow();
  });
});

describe('argon2id hashing', () => {
  it('hashes with a unique salt and verifies', async () => {
    const a = await hashPassword('violet-harbor-tractor-57-quietly');
    const b = await hashPassword('violet-harbor-tractor-57-quietly');
    expect(a).toMatch(/^\$argon2id\$/);
    expect(a).not.toEqual(b);
    expect(await verifyPassword(a, 'violet-harbor-tractor-57-quietly')).toBe(true);
    expect(await verifyPassword(a, 'wrong-password')).toBe(false);
    expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
  });
});
