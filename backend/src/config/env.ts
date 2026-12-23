import { z } from 'zod';

const MIN_SECRET_LENGTH = 32;

const csv = z
  .string()
  .default('')
  .transform((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

const boolString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

/**
 * Encryption keys are supplied as "keyId:base64Key" pairs, comma separated.
 * The first entry is the active key used for new encryptions; others are kept for decryption only.
 */
const encryptionKeys = z
  .string()
  .min(1, 'ENCRYPTION_KEYS is required')
  .transform((raw, ctx) => {
    const entries = raw.split(',').map((s) => s.trim());
    const keys: { id: string; key: Buffer }[] = [];
    for (const entry of entries) {
      const idx = entry.indexOf(':');
      if (idx <= 0) {
        ctx.addIssue({ code: 'custom', message: 'Each key must be "keyId:base64Key"' });
        return z.NEVER;
      }
      const id = entry.slice(0, idx);
      const key = Buffer.from(entry.slice(idx + 1), 'base64');
      if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id)) {
        ctx.addIssue({ code: 'custom', message: `Invalid key id "${id}"` });
        return z.NEVER;
      }
      if (key.length !== 32) {
        ctx.addIssue({
          code: 'custom',
          message: `Key "${id}" must decode to exactly 32 bytes (AES-256)`,
        });
        return z.NEVER;
      }
      keys.push({ id, key });
    }
    return keys;
  });

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    MONGODB_URI: z.string().url(),
    REDIS_URL: z.string().url().default('redis://127.0.0.1:6379'),
    /** Use in-memory rate limit storage (tests only). */
    RATE_LIMIT_MEMORY: boolString,

    JWT_ACCESS_SECRET: z.string().min(MIN_SECRET_LENGTH),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    JWT_ISSUER: z.string().default('agentreliability'),
    JWT_AUDIENCE: z.string().default('agentreliability-api'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),

    ENCRYPTION_KEYS: encryptionKeys,

    CORS_ORIGINS: csv,
    COOKIE_SECURE: boolString,
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

    /** Requests per minute per IP on login/register/password endpoints. */
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10000).default(10),
    AUTH_MAX_FAILED_LOGINS: z.coerce.number().int().min(3).max(50).default(8),
    AUTH_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    AUDIT_LOG_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(365),

    SWAGGER_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (!env.COOKIE_SECURE) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true in production',
        });
      }
      if (env.CORS_ORIGINS.length === 0 || env.CORS_ORIGINS.includes('*')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'CORS_ORIGINS must be an explicit allowlist in production',
        });
      }
      if (/change[-_]?me|example|secret/i.test(env.JWT_ACCESS_SECRET)) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET looks like a placeholder',
        });
      }
      if (env.RATE_LIMIT_MEMORY) {
        ctx.addIssue({
          code: 'custom',
          path: ['RATE_LIMIT_MEMORY'],
          message: 'In-memory rate limiting is not allowed in production',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    // Never print values: only paths and messages.
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}
