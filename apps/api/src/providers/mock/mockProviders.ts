import crypto from 'node:crypto';
import type {
  AuthContext,
  AuthProvider,
  AuthSession,
  Club,
  ClubConfig,
  DataRepository,
  FileStore,
  Match,
  MatchEvent,
  MatchVideo,
  Player,
  PlayerMatchStats,
  Role,
  SignedUploadUrl,
  UserProfile,
  VideoProvider,
  VideoRangeResult,
} from '@raktech/shared';
import {
  createInitialMockState,
  DEMO_PASSWORD,
  type DemoAccountSummary,
  type MockDatabaseState,
} from './seedData.js';

const MAX_RANGE_BYTES = 4 * 1024 * 1024; // ~4 MB Vercel Function response cap

function signPayload(payload: object, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyPayload<T>(token: string, secret: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export class MockAuthProvider implements AuthProvider {
  readonly mode = 'mock' as const;

  constructor(
    private readonly state: MockDatabaseState,
    private readonly secret: string,
  ) {}

  listDemoAccounts(): DemoAccountSummary[] {
    return this.state.users
      .filter((u) => u.isActive)
      .map((u) => {
        const club = u.clubId ? this.state.clubs.find((c) => c.id === u.clubId) : null;
        return {
          email: u.email,
          password: DEMO_PASSWORD,
          fullName: u.fullName,
          role: u.role,
          clubNameEn: club ? club.config.clubName.en : 'RakTech Sports (Admin)',
          clubNameAr: club ? club.config.clubName.ar : 'راك تك سبورتس (إدارة)',
          accentColor: club ? club.config.theme.accentColor : '#0D9488',
        };
      });
  }

  async loginWithPassword(email: string, password: string): Promise<AuthSession> {
    const normalized = email.trim().toLowerCase();
    const user = this.state.users.find((u) => u.email.toLowerCase() === normalized);
    const storedPassword = this.state.passwords.get(normalized);

    if (!user || !storedPassword || storedPassword !== password) {
      throw new Error('INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw new Error('ACCOUNT_DISABLED');
    }

    const club = user.clubId ? this.state.clubs.find((c) => c.id === user.clubId) ?? null : null;
    if (user.clubId && (!club || !club.isActive)) {
      throw new Error('CLUB_DISABLED');
    }

    const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60 * 12;
    const accessToken = signPayload({ sub: user.id, exp: expiresAt }, this.secret);

    return {
      accessToken,
      expiresAt,
      user,
      club,
      mode: 'mock',
    };
  }

  async verifyToken(accessToken: string): Promise<AuthContext | null> {
    const payload = verifyPayload<{ sub: string; exp: number }>(accessToken, this.secret);
    if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    const user = this.state.users.find((u) => u.id === payload.sub);
    if (!user || !user.isActive) {
      return null;
    }

    const club = user.clubId ? this.state.clubs.find((c) => c.id === user.clubId) ?? null : null;
    if (user.clubId && (!club || !club.isActive)) {
      return null;
    }

    return { user, club };
  }

  async requestPasswordReset(_email: string): Promise<{ ok: true }> {
    return { ok: true };
  }

  async setPassword(token: string, newPassword: string): Promise<{ ok: true }> {
    if (!token || newPassword.length < 8) {
      throw new Error('INVALID_PASSWORD_RESET');
    }
    return { ok: true };
  }

  async inviteUser(input: {
    email: string;
    fullName: string;
    role: Role;
    clubId: string | null;
  }): Promise<UserProfile> {
    const normalized = input.email.trim().toLowerCase();
    if (this.state.users.some((u) => u.email.toLowerCase() === normalized)) {
      throw new Error('EMAIL_ALREADY_EXISTS');
    }
    if (input.clubId) {
      const club = this.state.clubs.find((c) => c.id === input.clubId);
      if (!club) throw new Error('CLUB_NOT_FOUND');
      const activeCount = this.state.users.filter(
        (u) => u.clubId === input.clubId && u.isActive,
      ).length;
      if (activeCount >= club.maxUsers) {
        throw new Error('CLUB_MAX_USERS_REACHED');
      }
    }
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: crypto.randomUUID(),
      email: normalized,
      fullName: input.fullName,
      role: input.role,
      clubId: input.clubId,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.state.users.push(user);
    this.state.passwords.set(normalized, DEMO_PASSWORD);
    return user;
  }
}

export class MockDataRepository implements DataRepository {
  readonly mode = 'mock' as const;

  constructor(private readonly state: MockDatabaseState) {}

  private canReadClub(actor: AuthContext, clubId: string): boolean {
    if (!actor.user.isActive) return false;
    if (actor.user.role === 'ADMIN') return true;
    return actor.user.clubId === clubId;
  }

  async listClubs(actor: AuthContext): Promise<Club[]> {
    if (!actor.user.isActive) return [];
    if (actor.user.role === 'ADMIN') {
      return [...this.state.clubs];
    }
    return this.state.clubs.filter((c) => c.id === actor.user.clubId);
  }

  async getClubById(actor: AuthContext, clubId: string): Promise<Club | null> {
    if (!this.canReadClub(actor, clubId)) return null;
    return this.state.clubs.find((c) => c.id === clubId) ?? null;
  }

  async updateClubConfig(actor: AuthContext, clubId: string, config: ClubConfig): Promise<Club> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const club = this.state.clubs.find((c) => c.id === clubId);
    if (!club) throw new Error('NOT_FOUND');
    club.config = config;
    club.updatedAt = new Date().toISOString();
    return club;
  }

  async listUsers(actor: AuthContext, clubId?: string): Promise<UserProfile[]> {
    if (!actor.user.isActive) return [];
    if (actor.user.role === 'ADMIN') {
      return clubId
        ? this.state.users.filter((u) => u.clubId === clubId)
        : [...this.state.users];
    }
    return this.state.users.filter((u) => u.id === actor.user.id);
  }

  async listPlayers(actor: AuthContext, clubId: string): Promise<Player[]> {
    if (!this.canReadClub(actor, clubId)) return [];
    return this.state.players.filter((p) => p.clubId === clubId);
  }

  async listMatches(actor: AuthContext, clubId: string): Promise<Match[]> {
    if (!this.canReadClub(actor, clubId)) return [];
    return this.state.matches.filter((m) => {
      if (m.clubId !== clubId) return false;
      if (actor.user.role !== 'ADMIN' && m.status !== 'published') return false;
      return true;
    });
  }

  async getMatchById(actor: AuthContext, matchId: string): Promise<Match | null> {
    const match = this.state.matches.find((m) => m.id === matchId);
    if (!match) return null;
    if (!this.canReadClub(actor, match.clubId)) return null;
    if (actor.user.role !== 'ADMIN' && match.status !== 'published') return null;
    return match;
  }

  async getMatchVideo(actor: AuthContext, matchId: string): Promise<MatchVideo | null> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return null;
    return this.state.matchVideos.find((v) => v.matchId === matchId) ?? null;
  }

  async listMatchEvents(actor: AuthContext, matchId: string): Promise<MatchEvent[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    return this.state.events.filter((e) => e.matchId === matchId);
  }

  async listPlayerMatchStats(actor: AuthContext, matchId: string): Promise<PlayerMatchStats[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    return this.state.playerMatchStats.filter((s) => s.matchId === matchId);
  }
}

export class MockFileStore implements FileStore {
  readonly mode = 'mock' as const;

  constructor(private readonly state: MockDatabaseState) {}

  async createSignedUploadUrl(params: {
    clubId: string;
    matchId: string;
    fileName: string;
    contentType: string;
  }): Promise<SignedUploadUrl> {
    const storagePath = `mock/${params.clubId}/${params.matchId}/${params.fileName}`;
    return {
      uploadUrl: `/api/mock-upload?path=${encodeURIComponent(storagePath)}`,
      storagePath,
      expiresAt: Math.floor(Date.now() / 1000) + 600,
    };
  }

  async readFileText(storagePath: string): Promise<string> {
    return this.state.files.get(storagePath) ?? '';
  }
}

export class MockVideoProvider implements VideoProvider {
  readonly mode = 'mock' as const;

  constructor(
    private readonly secret: string,
    private readonly ttlSeconds = 300,
  ) {}

  async issueSignedStreamUrl(params: {
    actor: AuthContext;
    matchId: string;
    clubId: string;
    baseUrl: string;
  }): Promise<{ url: string; expiresAt: number }> {
    if (!params.actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    if (params.actor.user.role !== 'ADMIN' && params.actor.user.clubId !== params.clubId) {
      throw new Error('FORBIDDEN');
    }
    const expiresAt = Math.floor(Date.now() / 1000) + this.ttlSeconds;
    const token = signPayload(
      {
        userId: params.actor.user.id,
        clubId: params.clubId,
        matchId: params.matchId,
        exp: expiresAt,
      },
      this.secret,
    );
    const cleanBase = params.baseUrl.replace(/\/$/, '');
    return {
      url: `${cleanBase}/api/video/stream?token=${encodeURIComponent(token)}`,
      expiresAt,
    };
  }

  verifySignedStreamToken(token: string) {
    const payload = verifyPayload<{
      userId: string;
      clubId: string;
      matchId: string;
      exp: number;
    }>(token, this.secret);
    if (!payload || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  }

  async streamVideoRange(params: {
    driveFileId: string;
    rangeHeader?: string;
    maxChunkBytes?: number;
  }): Promise<VideoRangeResult> {
    // Deterministic 10 MB synthetic byte buffer for Range streaming & cap tests in mock mode
    const totalSize = 10 * 1024 * 1024;
    const maxChunk = Math.min(params.maxChunkBytes ?? MAX_RANGE_BYTES, MAX_RANGE_BYTES);

    let start = 0;
    let requestedEnd = totalSize - 1;

    if (params.rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(params.rangeHeader.trim());
      if (match) {
        start = Number.parseInt(match[1] ?? '0', 10);
        if (match[2]) {
          requestedEnd = Number.parseInt(match[2], 10);
        }
      }
    }

    start = Math.max(0, Math.min(start, totalSize - 1));
    const end = Math.min(requestedEnd, start + maxChunk - 1, totalSize - 1);
    const contentLength = end - start + 1;

    const chunk = new Uint8Array(contentLength);
    // Stamp header bytes with driveFileId signature for verification in tests
    const tag = Buffer.from(`MOCK_MP4:${params.driveFileId}`);
    chunk.set(tag.subarray(0, Math.min(tag.length, contentLength)), 0);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.close();
      },
    });

    return {
      stream,
      contentType: 'video/mp4',
      contentLength,
      rangeStart: start,
      rangeEnd: end,
      totalSize,
    };
  }
}

export function createMockProviders(secret: string) {
  const state = createInitialMockState();
  return {
    mode: 'mock' as const,
    state,
    auth: new MockAuthProvider(state, secret),
    repo: new MockDataRepository(state),
    files: new MockFileStore(state),
    video: new MockVideoProvider(secret),
  };
}
