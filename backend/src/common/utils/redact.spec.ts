import { redact, redactString } from './redact';

describe('redact', () => {
  it('masks sensitive keys at any depth', () => {
    expect(redact({ a: { apiKey: 'x', password: 'y', nested: [{ token: 'z' }] }, ok: 1 })).toEqual({
      a: { apiKey: '[REDACTED]', password: '[REDACTED]', nested: [{ token: '[REDACTED]' }] },
      ok: 1,
    });
  });

  it('masks provider keys and bearer tokens inside free text', () => {
    const s = redactString(
      'key sk-proj-abcdefghijklmnopqrstuv and Bearer abc.def.ghi and AIzaSyA1234567890123456789012345678901',
    );
    expect(s).not.toMatch(/sk-proj-abc|abc\.def|AIzaSy/);
  });
});
