import { BadRequestException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { zxcvbn, zxcvbnOptions } from '@zxcvbn-ts/core';
import * as zxcvbnCommon from '@zxcvbn-ts/language-common';
import * as zxcvbnEn from '@zxcvbn-ts/language-en';

zxcvbnOptions.setOptions({
  translations: zxcvbnEn.translations,
  graphs: zxcvbnCommon.adjacencyGraphs,
  dictionary: { ...zxcvbnCommon.dictionary, ...zxcvbnEn.dictionary },
});

/** OWASP-recommended Argon2id parameters (19 MiB, t=2, p=1). Salt is generated per hash. */
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const MIN_PASSWORD_SCORE = 3;

/**
 * Rejects weak passwords using zxcvbn (dictionary, keyboard patterns, user context).
 * TODO(security): add breached-password detection (HIBP k-anonymity range API).
 */
export function assertStrongPassword(password: string, userInputs: string[] = []): void {
  const result = zxcvbn(password, userInputs.filter(Boolean));
  if (result.score < MIN_PASSWORD_SCORE) {
    const hint = result.feedback.warning || result.feedback.suggestions[0] || 'Choose a longer, less predictable password.';
    throw new BadRequestException({
      message: 'Validation failed',
      errors: [{ path: 'password', message: `Password is too weak. ${hint}` }],
    });
  }
}

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false; // malformed hash -> fail closed
  }
}

/** Equalises response time for unknown accounts to reduce user enumeration. */
let dummyHash: Promise<string> | undefined;
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword('cm-dummy-password-for-timing-equalisation');
  await verifyPassword(await dummyHash, password);
}
