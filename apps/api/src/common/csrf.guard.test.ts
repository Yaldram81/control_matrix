import { ExecutionContext, ForbiddenException } from '@nestjs/common';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.NODE_ENV = 'test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { CsrfGuard } = require('./csrf.guard') as typeof import('./csrf.guard');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { safeEqual, generateToken } = require('./crypto') as typeof import('./crypto');

function ctx(method: string, cookie?: string, header?: string): ExecutionContext {
  const req = {
    method,
    cookies: cookie === undefined ? {} : { cm_csrf: cookie },
    header: (name: string) => (name.toLowerCase() === 'x-csrf-token' ? header : undefined),
  };
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

describe('CsrfGuard (double submit)', () => {
  const guard = new CsrfGuard();
  const token = generateToken();

  it('allows safe methods without a token', () => {
    expect(guard.canActivate(ctx('GET'))).toBe(true);
  });

  it('allows writes when cookie and header match', () => {
    expect(guard.canActivate(ctx('POST', token, token))).toBe(true);
  });

  it.each([
    ['missing both', undefined, undefined],
    ['missing header', token, undefined],
    ['missing cookie', undefined, token],
    ['mismatch', token, generateToken()],
    ['empty values', '', ''],
  ])('rejects writes with %s', (_label, cookie, header) => {
    expect(() => guard.canActivate(ctx('DELETE', cookie, header))).toThrow(ForbiddenException);
  });
});

describe('safeEqual', () => {
  it('compares in constant time and handles bad input', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual(undefined, 'abc')).toBe(false);
    expect(safeEqual('', '')).toBe(false);
  });
});
