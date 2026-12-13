import type {
  AiInsight,
  Annotation,
  AuthSession,
  ChangeRequest,
  Club,
  CreateClubInput,
  DrawingShape,
  InviteUserInput,
  Match,
  MatchEvent,
  MatchIngestInput,
  MatchVideo,
  Player,
  PlayerMatchStats,
  SignedUploadUrl,
  UpdateChangeRequestInput,
  UpdateClubInput,
  UserProfile,
  ValidationReport,
} from '@raktech/shared';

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
  getMatchCenter: (token: string, matchId: string) =>
    apiFetch<{
      match: Match;
      players: Player[];
      events: MatchEvent[];
      playerStats: PlayerMatchStats[];
      video: MatchVideo | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/center`, { token }),
  getMatchVideoUrl: (token: string, matchId: string) =>
    apiFetch<{ url: string; expiresAt: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/video-url`,
      { token },
    ),
  listPlayers: (token: string, clubId?: string) =>
    apiFetch<{
      players: Player[];
      events: MatchEvent[];
      stats: PlayerMatchStats[];
      matches: Match[];
    }>(clubId ? `/api/players?clubId=${encodeURIComponent(clubId)}` : '/api/players', { token }),
  getPlayerProfile: (token: string, playerId: string) =>
    apiFetch<{
      player: Player;
      players: Player[];
      events: MatchEvent[];
      stats: PlayerMatchStats[];
      matches: Match[];
    }>(`/api/players/${encodeURIComponent(playerId)}`, { token }),
  getSeasonData: (token: string, clubId?: string) =>
    apiFetch<{
      matches: Match[];
      players: Player[];
      events: MatchEvent[];
      stats: PlayerMatchStats[];
    }>(clubId ? `/api/season?clubId=${encodeURIComponent(clubId)}` : '/api/season', { token }),
  listClubs: (token: string) => apiFetch<{ clubs: Club[] }>('/api/clubs', { token }),
  createClub: (token: string, input: CreateClubInput) =>
    apiFetch<{ club: Club }>('/api/admin/clubs', { method: 'POST', token, body: input }),
  updateClub: (token: string, clubId: string, input: UpdateClubInput) =>
    apiFetch<{ club: Club }>(`/api/admin/clubs/${encodeURIComponent(clubId)}`, {
      method: 'PATCH',
      token,
      body: input,
    }),
  listAdminUsers: (token: string, clubId?: string) =>
    apiFetch<{ users: UserProfile[] }>(
      clubId ? `/api/admin/users?clubId=${encodeURIComponent(clubId)}` : '/api/admin/users',
      { token },
    ),
  inviteUser: (token: string, input: InviteUserInput) =>
    apiFetch<{ user: UserProfile }>('/api/admin/users/invite', {
      method: 'POST',
      token,
      body: input,
    }),
  setUserActive: (token: string, userId: string, isActive: boolean) =>
    apiFetch<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      token,
      body: { isActive },
    }),
  createSignedUploadUrl: (
    token: string,
    body: { clubId: string; matchId: string; fileName: string; contentType: string },
  ) =>
    apiFetch<SignedUploadUrl>('/api/admin/uploads/signed-url', {
      method: 'POST',
      token,
      body,
    }),
  uploadTextToSignedUrl: async (uploadUrl: string, content: string, contentType = 'text/csv') => {
    const resolvedUrl = uploadUrl.startsWith('http') ? uploadUrl : `${API_BASE}${uploadUrl}`;
    const res = await fetch(resolvedUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: content,
    });
    if (!res.ok) {
      throw new ApiError(res.status, 'STORAGE_UPLOAD_FAILED');
    }
  },
  ingestMatch: (token: string, input: MatchIngestInput) =>
    apiFetch<{ match: Match; report: ValidationReport }>('/api/admin/matches/ingest', {
      method: 'POST',
      token,
      body: input,
    }),
  listAdminMatches: (token: string, clubId?: string) =>
    apiFetch<{ matches: Match[] }>(
      clubId ? `/api/admin/matches?clubId=${encodeURIComponent(clubId)}` : '/api/admin/matches',
      { token },
    ),
  getMatchValidationReport: (token: string, matchId: string) =>
    apiFetch<{ report: ValidationReport }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/validation`,
      { token },
    ),
  publishMatch: (token: string, matchId: string) =>
    apiFetch<{ match: Match }>(`/api/admin/matches/${encodeURIComponent(matchId)}/publish`, {
      method: 'POST',
      token,
    }),
  listAdminChangeRequests: (token: string, clubId?: string) =>
    apiFetch<{ requests: ChangeRequest[] }>(
      clubId
        ? `/api/admin/change-requests?clubId=${encodeURIComponent(clubId)}`
        : '/api/admin/change-requests',
      { token },
    ),
  updateChangeRequest: (token: string, requestId: string, input: UpdateChangeRequestInput) =>
    apiFetch<{ request: ChangeRequest }>(
      `/api/admin/change-requests/${encodeURIComponent(requestId)}`,
      { method: 'PATCH', token, body: input },
    ),
  listAnnotations: (token: string, matchId: string) =>
    apiFetch<{ annotations: Annotation[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/annotations`,
      { token },
    ),
  saveAnnotation: (
    token: string,
    matchId: string,
    body: { title: string; shapes: DrawingShape[] },
  ) =>
    apiFetch<{ annotation: Annotation }>(
      `/api/matches/${encodeURIComponent(matchId)}/annotations`,
      { method: 'POST', token, body },
    ),
  deleteAnnotation: (token: string, annotationId: string) =>
    apiFetch<{ ok: true }>(`/api/annotations/${encodeURIComponent(annotationId)}`, {
      method: 'DELETE',
      token,
    }),
  listAiInsights: (token: string, matchId: string) =>
    apiFetch<{ insights: AiInsight[] }>(`/api/matches/${encodeURIComponent(matchId)}/insights`, {
      token,
    }),
  generateAiInsights: (token: string, matchId: string) =>
    apiFetch<{ insights: AiInsight[] }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/insights/generate`,
      { method: 'POST', token },
    ),
  approveAiInsight: (token: string, insightId: string, approved: boolean) =>
    apiFetch<{ insight: AiInsight }>(
      `/api/admin/insights/${encodeURIComponent(insightId)}/approve`,
      { method: 'PATCH', token, body: { approved } },
    ),
};
