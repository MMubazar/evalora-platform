import { randomBytes } from 'node:crypto';
import { validateEnv } from './env';

const base = {
  MONGODB_URI: 'mongodb://localhost:27017/x',
  JWT_ACCESS_SECRET: randomBytes(48).toString('base64'),
  ENCRYPTION_KEYS: `k1:${randomBytes(32).toString('base64')}`,
};

describe('validateEnv', () => {
  it('accepts a minimal dev config', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.ENCRYPTION_KEYS[0].id).toBe('k1');
  });

  it('rejects short secrets and wrong-size keys without echoing values', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => validateEnv({ ...base, ENCRYPTION_KEYS: 'k1:c2hvcnQ=' })).toThrow(/32 bytes/);
    expect(() => validateEnv({ ...base, ENCRYPTION_KEYS: 'k1:c2hvcnQ=' })).not.toThrow(/c2hvcnQ=/);
  });

  it('enforces production hardening', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(/COOKIE_SECURE[\s\S]*CORS_ORIGINS/);
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production', COOKIE_SECURE: 'true', CORS_ORIGINS: 'https://app.example.com' }),
    ).not.toThrow();
  });
});
