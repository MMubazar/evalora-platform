import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, refreshSession } from './api';
import { useAuthStore } from './auth-store';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const user = { id: 'u1', email: 'a@b.co', name: 'A', lastLoginAt: null, createdAt: '' };

describe('api client', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    useAuthStore.setState({ accessToken: 'old', user: null, status: 'authenticated' });
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('sends the bearer token and never puts it in the URL', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await api('/workspaces');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/workspaces');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer old');
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { message: 'expired' }))
      .mockResolvedValueOnce(json(200, { accessToken: 'new', user, expiresIn: 900 }))
      .mockResolvedValueOnce(json(200, { ok: 1 }));
    await expect(api('/users/me')).resolves.toEqual({ ok: 1 });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/refresh');
    expect((fetchMock.mock.calls[1][1]?.headers as Record<string, string>)['X-Requested-With']).toBe('agentreliability');
    expect((fetchMock.mock.calls[2][1]?.headers as Record<string, string>).Authorization).toBe('Bearer new');
  });

  it('shares one refresh across concurrent callers', async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const a = refreshSession();
    const b = refreshSession();
    resolve(json(200, { accessToken: 'n', user, expiresIn: 900 }));
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries refresh after a multi-tab race (409)', async () => {
    fetchMock.mockResolvedValueOnce(json(409, { code: 'REFRESH_RACE' })).mockResolvedValueOnce(json(200, { accessToken: 'n2', user, expiresIn: 900 }));
    expect(await refreshSession()).toBe(true);
    expect(useAuthStore.getState().accessToken).toBe('n2');
  });

  it('clears the session when refresh fails and surfaces ApiError with details', async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    await expect(api('/users/me')).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore.getState().status).toBe('anonymous');
    expect(useAuthStore.getState().accessToken).toBeNull();

    fetchMock.mockResolvedValueOnce(json(400, { message: ['email must be an email', 'x'], requestId: 'r1' }));
    const err = (await api('/auth/login', { auth: false }).catch((e: unknown) => e)) as ApiError;
    expect(err.message).toBe('email must be an email');
    expect(err.details).toHaveLength(2);
    expect(err.requestId).toBe('r1');
  });
});
