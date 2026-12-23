import { z } from 'zod';

/** Mirrors the backend password policy so users get feedback before submitting. */
export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(128, 'Use at most 128 characters')
  .refine((v) => !/^(.)\1+$/.test(v), 'Cannot be a single repeated character');

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let score = 0;
  if (pw.length >= 12) score++;
  if (pw.length >= 16) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  const s = Math.min(score, 4) as 0 | 1 | 2 | 3 | 4;
  return { score: s, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][s] };
}

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Required')
  .max(100, 'Too long')
  .refine((v) => !/[<>]/.test(v), 'Contains invalid characters');
