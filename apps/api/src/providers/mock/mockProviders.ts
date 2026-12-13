import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  generateStatGroundedInsights,
  type AiInsight,
  type Annotation,
  type AuthContext,
  type AuthProvider,
  type AuthSession,
  type ChangeRequest,
  type Club,
  type ClubConfig,
  type CreateChangeRequestInput,
  type CreateClubInput,
  type DataRepository,
  type FileStore,
  type Match,
  type MatchEvent,
  type MatchIngestInput,
  type MatchVideo,
  type Player,
  type PlayerMatchStats,
  type Role,
  type SaveAnnotationInput,
  type SignedUploadUrl,
  type UpdateChangeRequestInput,
  type UpdateClubInput,
  type UserProfile,
  type ValidationReport,
  type VideoProvider,
  type VideoRangeResult,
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

  async createClub(actor: AuthContext, input: CreateClubInput): Promise<Club> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    if (this.state.clubs.some((c) => c.slug === input.slug)) {
      throw new Error('CLUB_SLUG_EXISTS');
    }
    const now = new Date().toISOString();
    const club: Club = {
      id: crypto.randomUUID(),
      slug: input.slug,
      name: input.name,
      maxUsers: input.maxUsers,
      isActive: true,
      driveFolderId: input.driveFolderId ?? null,
      config: input.config,
      createdAt: now,
      updatedAt: now,
    };
    this.state.clubs.push(club);
    return club;
  }

  async updateClub(actor: AuthContext, clubId: string, input: UpdateClubInput): Promise<Club> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const club = this.state.clubs.find((c) => c.id === clubId);
    if (!club) throw new Error('NOT_FOUND');
    if (input.name !== undefined) club.name = input.name;
    if (input.maxUsers !== undefined) club.maxUsers = input.maxUsers;
    if (input.isActive !== undefined) club.isActive = input.isActive;
    if (input.driveFolderId !== undefined) club.driveFolderId = input.driveFolderId;
    if (input.config !== undefined) club.config = input.config;
    club.updatedAt = new Date().toISOString();
    return club;
  }

  async updateClubConfig(actor: AuthContext, clubId: string, config: ClubConfig): Promise<Club> {
    return this.updateClub(actor, clubId, { config });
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

  async setUserActive(actor: AuthContext, userId: string, isActive: boolean): Promise<UserProfile> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const user = this.state.users.find((u) => u.id === userId);
    if (!user) throw new Error('NOT_FOUND');
    if (user.id === actor.user.id && !isActive) {
      throw new Error('CANNOT_DISABLE_SELF');
    }
    if (isActive && user.clubId) {
      const club = this.state.clubs.find((c) => c.id === user.clubId);
      const activeCount = this.state.users.filter(
        (u) => u.clubId === user.clubId && u.isActive && u.id !== user.id,
      ).length;
      if (club && activeCount >= club.maxUsers) {
        throw new Error('CLUB_MAX_USERS_REACHED');
      }
    }
    user.isActive = isActive;
    user.updatedAt = new Date().toISOString();
    return user;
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

  async listAllMatches(actor: AuthContext, clubId?: string): Promise<Match[]> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    return clubId
      ? this.state.matches.filter((m) => m.clubId === clubId)
      : [...this.state.matches];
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

  async createIngestedDraftMatch(
    actor: AuthContext,
    params: {
      input: MatchIngestInput;
      events: Array<Omit<MatchEvent, 'id' | 'matchId' | 'clubId'>>;
      playerStats: Array<Omit<PlayerMatchStats, 'id' | 'matchId' | 'clubId'>>;
      report: ValidationReport;
    },
  ): Promise<{ match: Match; report: ValidationReport }> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const club = this.state.clubs.find((c) => c.id === params.input.clubId);
    if (!club) throw new Error('CLUB_NOT_FOUND');

    const now = new Date().toISOString();
    const matchId = crypto.randomUUID();
    const match: Match = {
      id: matchId,
      clubId: params.input.clubId,
      season: params.input.season,
      competition: params.input.competition,
      round: params.input.round,
      matchDate: params.input.matchDate,
      opponentName: params.input.opponentName,
      isHome: params.input.isHome,
      fullTimeGoalsFor: params.input.fullTimeGoalsFor,
      fullTimeGoalsAgainst: params.input.fullTimeGoalsAgainst,
      halfTimeGoalsFor: params.input.halfTimeGoalsFor,
      halfTimeGoalsAgainst: params.input.halfTimeGoalsAgainst,
      status: 'draft',
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.matches.unshift(match);

    this.state.matchVideos.push({
      id: crypto.randomUUID(),
      matchId,
      clubId: params.input.clubId,
      driveFileId: params.input.driveFileId,
      firstHalfOffsetSec: params.input.firstHalfOffsetSec,
      secondHalfOffsetSec: params.input.secondHalfOffsetSec,
      durationSec: null,
      createdAt: now,
    });

    for (const ev of params.events) {
      this.state.events.push({
        ...ev,
        id: crypto.randomUUID(),
        matchId,
        clubId: params.input.clubId,
      });
    }

    for (const st of params.playerStats) {
      this.state.playerMatchStats.push({
        ...st,
        id: crypto.randomUUID(),
        matchId,
        clubId: params.input.clubId,
      });
    }

    this.state.validationReports.set(matchId, params.report);
    return { match, report: params.report };
  }

  async getMatchValidationReport(
    actor: AuthContext,
    matchId: string,
  ): Promise<ValidationReport | null> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const existing = this.state.validationReports.get(matchId);
    if (existing) return existing;
    const match = this.state.matches.find((m) => m.id === matchId);
    if (!match) return null;
    const matchEvents = this.state.events.filter((e) => e.matchId === matchId);
    const matchStats = this.state.playerMatchStats.filter((s) => s.matchId === matchId);
    return {
      canPublish: true,
      attackDirection: { firstHalf: 'L2R', secondHalf: 'R2L', valid: true },
      totals: {
        totalEvents: matchEvents.length,
        matchedEvents: matchEvents.filter((e) => e.playerId !== null).length,
        unmatchedPlayers: [],
        goalsInEvents: matchEvents.filter((e) => e.type === 'shot' && e.result === 'goal').length,
        expectedGoalsFor: match.fullTimeGoalsFor,
        sumPlayerPasses: matchStats.reduce((a, s) => a + s.passesAttempted, 0),
        totalPassEvents: matchEvents.filter((e) => e.type === 'pass').length,
        totalsMatch: true,
      },
      errors: [],
      warnings: [],
    };
  }

  async publishMatch(actor: AuthContext, matchId: string): Promise<Match> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const match = this.state.matches.find((m) => m.id === matchId);
    if (!match) throw new Error('NOT_FOUND');

    const report = await this.getMatchValidationReport(actor, matchId);
    if (report && !report.canPublish) {
      throw new Error('VALIDATION_BLOCKED');
    }

    match.status = 'published';
    match.publishedAt = new Date().toISOString();
    match.updatedAt = match.publishedAt;
    return match;
  }

  async listChangeRequests(actor: AuthContext, clubId?: string): Promise<ChangeRequest[]> {
    if (!actor.user.isActive) return [];
    if (actor.user.role === 'ADMIN') {
      return clubId
        ? this.state.changeRequests.filter((r) => r.clubId === clubId)
        : [...this.state.changeRequests];
    }
    return this.state.changeRequests.filter((r) => r.clubId === actor.user.clubId);
  }

  async createChangeRequest(
    actor: AuthContext,
    input: CreateChangeRequestInput,
  ): Promise<ChangeRequest> {
    if (!actor.user.isActive || actor.user.role !== 'TECH_STAFF' || !actor.user.clubId) {
      throw new Error('FORBIDDEN');
    }
    const now = new Date().toISOString();
    const req: ChangeRequest = {
      id: crypto.randomUUID(),
      clubId: actor.user.clubId,
      matchId: input.matchId ?? null,
      requestedBy: actor.user.id,
      category: input.category,
      description: input.description,
      status: 'open',
      adminNote: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.changeRequests.unshift(req);
    return req;
  }

  async updateChangeRequest(
    actor: AuthContext,
    requestId: string,
    input: UpdateChangeRequestInput,
  ): Promise<ChangeRequest> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const req = this.state.changeRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('NOT_FOUND');
    req.status = input.status;
    if (input.adminNote !== undefined) req.adminNote = input.adminNote;
    req.updatedAt = new Date().toISOString();
    return req;
  }

  async listAnnotations(actor: AuthContext, matchId: string): Promise<Annotation[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    if (actor.user.role === 'ADMIN') {
      return this.state.annotations.filter((a) => a.matchId === matchId);
    }
    return this.state.annotations.filter(
      (a) => a.matchId === matchId && a.clubId === actor.user.clubId && a.userId === actor.user.id,
    );
  }

  async saveAnnotation(actor: AuthContext, input: SaveAnnotationInput): Promise<Annotation> {
    if (!actor.user.isActive || actor.user.role !== 'TECH_STAFF' || !actor.user.clubId) {
      throw new Error('FORBIDDEN');
    }
    const match = await this.getMatchById(actor, input.matchId);
    if (!match || match.clubId !== actor.user.clubId) {
      throw new Error('FORBIDDEN');
    }
    const now = new Date().toISOString();
    const annotation: Annotation = {
      id: crypto.randomUUID(),
      matchId: input.matchId,
      clubId: actor.user.clubId,
      userId: actor.user.id,
      title: input.title,
      payload: { shapes: input.shapes },
      createdAt: now,
      updatedAt: now,
    };
    this.state.annotations.unshift(annotation);
    return annotation;
  }

  async deleteAnnotation(actor: AuthContext, annotationId: string): Promise<void> {
    const idx = this.state.annotations.findIndex((a) => a.id === annotationId);
    if (idx === -1) throw new Error('NOT_FOUND');
    const existing = this.state.annotations[idx]!;
    if (actor.user.role !== 'ADMIN' && existing.userId !== actor.user.id) {
      throw new Error('FORBIDDEN');
    }
    this.state.annotations.splice(idx, 1);
  }

  async listAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    return this.state.aiInsights.filter((ins) => {
      if (ins.matchId !== matchId) return false;
      if (actor.user.role !== 'ADMIN' && !ins.approved) return false;
      return true;
    });
  }

  async generateAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const match = await this.getMatchById(actor, matchId);
    if (!match) throw new Error('NOT_FOUND');
    const [events, players] = await Promise.all([
      this.listMatchEvents(actor, matchId),
      this.listPlayers(actor, match.clubId),
    ]);
    const drafts = generateStatGroundedInsights({ match, events, players });
    const now = new Date().toISOString();
    const created: AiInsight[] = drafts.map((d) => ({
      id: crypto.randomUUID(),
      matchId,
      clubId: match.clubId,
      category: d.category,
      contentEn: d.contentEn,
      contentAr: d.contentAr,
      approved: false,
      approvedBy: null,
      approvedAt: null,
      createdAt: now,
    }));
    this.state.aiInsights.unshift(...created);
    return created;
  }

  async approveAiInsight(
    actor: AuthContext,
    insightId: string,
    approved: boolean,
  ): Promise<AiInsight> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) {
      throw new Error('FORBIDDEN');
    }
    const insight = this.state.aiInsights.find((i) => i.id === insightId);
    if (!insight) throw new Error('NOT_FOUND');
    insight.approved = approved;
    insight.approvedBy = approved ? actor.user.id : null;
    insight.approvedAt = approved ? new Date().toISOString() : null;
    return insight;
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
    const storagePath = `mock/${params.clubId}/${params.matchId}/${Date.now()}-${params.fileName}`;
    return {
      uploadUrl: `/api/mock-upload?path=${encodeURIComponent(storagePath)}`,
      storagePath,
      expiresAt: Math.floor(Date.now() / 1000) + 600,
    };
  }

  async readFileText(storagePath: string): Promise<string> {
    return this.state.files.get(storagePath) ?? '';
  }

  async saveFileText(storagePath: string, content: string): Promise<void> {
    this.state.files.set(storagePath, content);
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
    const maxChunk = Math.min(params.maxChunkBytes ?? MAX_RANGE_BYTES, MAX_RANGE_BYTES);

    // Optional real local sample MP4 file if provided via env or apps/api/assets/sample-match.mp4
    const localVideoPath =
      process.env.MOCK_SAMPLE_VIDEO_PATH ||
      path.resolve(process.cwd(), 'apps/api/assets/sample-match.mp4');

    if (fs.existsSync(localVideoPath)) {
      const stat = fs.statSync(localVideoPath);
      const totalSize = stat.size;
      let start = 0;
      let requestedEnd = totalSize - 1;

      if (params.rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(params.rangeHeader.trim());
        if (match) {
          start = Number.parseInt(match[1] ?? '0', 10);
          if (match[2]) requestedEnd = Number.parseInt(match[2], 10);
        }
      }

      start = Math.max(0, Math.min(start, totalSize - 1));
      const end = Math.min(requestedEnd, start + maxChunk - 1, totalSize - 1);
      const nodeStream = fs.createReadStream(localVideoPath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

      return {
        stream: webStream,
        contentType: 'video/mp4',
        contentLength: end - start + 1,
        rangeStart: start,
        rangeEnd: end,
        totalSize,
      };
    }

    // Deterministic 10 MB synthetic byte buffer for Range streaming & cap tests in mock mode
    const totalSize = 10 * 1024 * 1024;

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
