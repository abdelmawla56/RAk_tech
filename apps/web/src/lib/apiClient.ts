import type { AuthSession, Club, Match, UserProfile } from '@raktech/shared';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export interface DemoAccountItem {
  email: string;
  password: string;
  fullName: string;
  role: UserProfile['role'];
  clubNameEn: string;
  clubNameAr: string;
  accentColor: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

async function apiFetch<T>(
  path: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(res.status, String(data.error ?? 'REQUEST_FAILED'));
  }
  return data as T;
}

export const apiClient = {
  health: () => apiFetch<{ ok: boolean; mode: 'mock' | 'real' }>('/api/health'),
  listDemoAccounts: () => apiFetch<{ accounts: DemoAccountItem[] }>('/api/auth/demo-accounts'),
  login: (email: string, password: string) =>
    apiFetch<{ session: AuthSession }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  me: (token: string) =>
    apiFetch<{ user: UserProfile; club: Club | null; mode: 'mock' | 'real' }>('/api/auth/me', {
      token,
    }),
  forgotPassword: (email: string) =>
    apiFetch<{ ok: true }>('/api/auth/forgot-password', {
      method: 'POST',
      body: { email },
    }),
  setPassword: (token: string, password: string) =>
    apiFetch<{ ok: true }>('/api/auth/set-password', {
      method: 'POST',
      body: { token, password },
    }),
  listMatches: (token: string, clubId?: string) =>
    apiFetch<{ matches: Match[] }>(
      clubId ? `/api/matches?clubId=${encodeURIComponent(clubId)}` : '/api/matches',
      { token },
    ),
  listClubs: (token: string) => apiFetch<{ clubs: Club[] }>('/api/clubs', { token }),
};
