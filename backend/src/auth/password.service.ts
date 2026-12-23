import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

// OWASP Password Storage Cheat Sheet baseline for argon2id.
const ARGON_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

const COMMON_PASSWORDS = new Set([
  'password1234', 'password12345', '123456789012', 'qwertyuiop12', 'iloveyou1234', 'administrator',
  'letmein12345', 'welcome12345', 'changeme1234', 'passwordpassword', 'qwertyqwerty',
]);

@Injectable()
export class PasswordService {
  /** Precomputed hash used to equalize timing when the user does not exist. */
  private dummyHash: Promise<string> = argon2.hash('timing-equalization-placeholder', ARGON_OPTIONS);

  hash(password: string): Promise<string> {
    return argon2.hash(password, ARGON_OPTIONS);
  }

  async verify(hash: string | null, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash ?? (await this.dummyHash), password);
    } catch {
      return false;
    }
  }

  /** Returns a reason the password is unacceptable, or null when it passes policy. */
  policyViolation(password: string, email?: string): string | null {
    if (password.length < 12) return 'Password must be at least 12 characters';
    if (password.length > 128) return 'Password must be at most 128 characters';
    if (COMMON_PASSWORDS.has(password.toLowerCase())) return 'Password is too common';
    if (/^(.)\1+$/.test(password)) return 'Password cannot be a single repeated character';
    const local = email?.split('@')[0]?.toLowerCase();
    if (local && local.length >= 4 && password.toLowerCase().includes(local)) {
      return 'Password must not contain your email name';
    }
    return null;
  }
}
