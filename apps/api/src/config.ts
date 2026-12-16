import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url(),
  WEB_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((v) => v.split(',').map((o) => o.trim()).filter(Boolean)),
  COOKIE_SECURE: bool.optional(),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(24 * 60).default(30),
  SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(72).default(8),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
});

export type AppConfig = Omit<z.infer<typeof envSchema>, 'COOKIE_SECURE'> & {
  COOKIE_SECURE: boolean;
  isProduction: boolean;
};

let cached: AppConfig | undefined;

/** Loads and validates configuration once. Fails closed on invalid/missing values. */
export function loadConfig(): AppConfig {
  if (cached) return cached;

  const envFile = join(__dirname, '..', '.env');
  if (process.env.NODE_ENV !== 'production' && existsSync(envFile)) {
    process.loadEnvFile(envFile);
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Report variable names only - never echo values (they may be secrets).
    const keys = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid configuration for: ${keys}`);
  }

  const isProduction = parsed.data.NODE_ENV === 'production';
  const cookieSecure = parsed.data.COOKIE_SECURE ?? isProduction;
  if (isProduction && !cookieSecure) {
    throw new Error('COOKIE_SECURE must be true in production');
  }
  if (parsed.data.WEB_ORIGINS.includes('*')) {
    throw new Error('Wildcard CORS origins are not allowed');
  }

  cached = { ...parsed.data, COOKIE_SECURE: cookieSecure, isProduction };
  return cached;
}

/** Cookie names: __Host- prefix requires Secure, so it is only used over HTTPS. */
export function cookieNames(config: AppConfig) {
  const prefix = config.COOKIE_SECURE ? '__Host-' : '';
  return {
    session: `${prefix}cm_session`,
    csrf: `${prefix}cm_csrf`,
  };
}
