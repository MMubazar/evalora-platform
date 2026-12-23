import { randomBytes } from 'node:crypto';
import { EncryptionService } from './encryption.service';
import type { AppConfigService } from '../../config/app-config.service';

const k1 = { id: 'k1', key: randomBytes(32) };
const k2 = { id: 'k2', key: randomBytes(32) };
const svc = (keys: { id: string; key: Buffer }[]) =>
  new EncryptionService({ get: () => keys } as unknown as AppConfigService);

describe('EncryptionService', () => {
  it('round-trips with matching associated data', () => {
    const s = svc([k1]);
    const enc = s.encrypt('sk-secret-value', 'ws:1');
    expect(enc.ciphertext).not.toContain('sk-secret');
    expect(s.decrypt(enc, 'ws:1')).toBe('sk-secret-value');
  });

  it('uses a fresh IV for every encryption', () => {
    const s = svc([k1]);
    expect(s.encrypt('x', 'a').iv).not.toBe(s.encrypt('x', 'a').iv);
  });

  it('rejects ciphertext moved to another owner (AAD mismatch)', () => {
    const s = svc([k1]);
    const enc = s.encrypt('secret', 'ws:1');
    expect(() => s.decrypt(enc, 'ws:2')).toThrow();
  });

  it('rejects tampered ciphertext', () => {
    const s = svc([k1]);
    const enc = s.encrypt('secret', 'ws:1');
    const buf = Buffer.from(enc.ciphertext, 'base64');
    buf[0] ^= 0xff;
    expect(() => s.decrypt({ ...enc, ciphertext: buf.toString('base64') }, 'ws:1')).toThrow();
  });

  it('decrypts with retired keys and flags them for rotation', () => {
    const old = svc([k1]).encrypt('secret', 'ws');
    const rotated = svc([k2, k1]);
    expect(rotated.decrypt(old, 'ws')).toBe('secret');
    expect(rotated.needsRotation(old)).toBe(true);
    expect(rotated.encrypt('x', 'ws').keyId).toBe('k2');
  });
});
