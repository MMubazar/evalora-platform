import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const svc = new PasswordService();

  it('hashes with argon2id and verifies', async () => {
    const hash = await svc.hash('a long passphrase here');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await svc.verify(hash, 'a long passphrase here')).toBe(true);
    expect(await svc.verify(hash, 'wrong passphrase here')).toBe(false);
  });

  it('verify(null) is false (dummy-hash timing path)', async () => {
    expect(await svc.verify(null, 'anything at all')).toBe(false);
  });

  it('enforces policy', () => {
    expect(svc.policyViolation('short')).toMatch(/12/);
    expect(svc.policyViolation('password1234')).toMatch(/common/);
    expect(svc.policyViolation('aaaaaaaaaaaaaa')).toMatch(/repeated/);
    expect(svc.policyViolation('adalovelace-rocks', 'adalovelace@x.io')).toMatch(/email/);
    expect(svc.policyViolation('correct horse battery staple', 'ada@x.io')).toBeNull();
  });
});
