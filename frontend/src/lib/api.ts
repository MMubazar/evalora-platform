'use client';

import { useAuthStore } from './auth-store';
import type { AuthResponse } from './types';

const BASE = '/api/v1';
const CSRF_HEADERS = { 'X-Requested-With': 'agentreliability' };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: string[],
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let body: { message?: string | string[]; code?: string; requestId?: string } = {};
  try {
    body = (await res.json()) as typeof body;
  } catch {
    /* non-JSON error */
  }
  const details = Array.isArray(body.message) ? body.message : undefined;
  const message = details?.[0] ?? (typeof body.message === 'string' ? body.message : `Request failed (${res.status})`);
  return new ApiError(res.status, message, body.code, details, body.requestId);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let refreshInFlight: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'same-origin', headers: CSRF_HEADERS });
    if (res.ok) {
      const data = (await res.json()) as AuthResponse;
      useAuthStore.getState().setSession(data.accessToken, data.user);
      return true;
    }
    // Another tab rotated the token a moment ago; the browser now holds the new cookie.
    if (res.status === 409) {
      await sleep(250);
      continue;
    }
    break;
  }
  useAuthStore.getState().clear();
  return false;
}

/**
 * Single-flight refresh: concurrent callers in this tab share one request; across tabs the
 * Web Locks API serializes refreshes so rotation reuse detection isn't tripped.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    const run = () => doRefresh().catch(() => {
      useAuthStore.getState().clear();
      return false;
    });
    const locked =
      typeof navigator !== 'undefined' && 'locks' in navigator
        ? navigator.locks.request('ar-refresh', run)
        : run();
    refreshInFlight = Promise.resolve(locked).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  csrf?: boolean;
  signal?: AbortSignal;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, csrf = false, signal } = opts;

  const send = () => {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (csrf) Object.assign(headers, CSRF_HEADERS);
    const token = useAuthStore.getState().accessToken;
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    return fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal,
    });
  };

  let res = await send();
  if (res.status === 401 && auth) {
    if (await refreshSession()) res = await send();
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function logout(): Promise<void> {
  try {
    await api<void>('/auth/logout', { method: 'POST', auth: false, csrf: true });
  } finally {
    useAuthStore.getState().clear();
  }
}
