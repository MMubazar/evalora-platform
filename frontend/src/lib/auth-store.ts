'use client';

import { create } from 'zustand';
import type { User } from './types';

type Status = 'unknown' | 'authenticated' | 'anonymous';

interface AuthState {
  /** Access token lives in memory only — never localStorage/sessionStorage. */
  accessToken: string | null;
  user: User | null;
  status: Status;
  setSession: (accessToken: string, user?: User) => void;
  setUser: (user: User) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  status: 'unknown',
  setSession: (accessToken, user) => set((s) => ({ accessToken, user: user ?? s.user, status: 'authenticated' })),
  setUser: (user) => set({ user }),
  clear: () => set({ accessToken: null, user: null, status: 'anonymous' }),
}));
