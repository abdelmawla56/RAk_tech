import type {
  AuthSession,
  Club,
  ClubConfig,
  Match,
  MatchEvent,
  MatchVideo,
  Player,
  PlayerMatchStats,
  Role,
  UserProfile,
} from './schemas.js';

export interface AuthContext {
  user: UserProfile;
  club: Club | null;
}

export interface AuthProvider {
  readonly mode: 'mock' | 'real';
  loginWithPassword(email: string, password: string): Promise<AuthSession>;
  verifyToken(accessToken: string): Promise<AuthContext | null>;
  requestPasswordReset(email: string): Promise<{ ok: true }>;
  setPassword(token: string, newPassword: string): Promise<{ ok: true }>;
  inviteUser(input: {
    email: string;
    fullName: string;
    role: Role;
    clubId: string | null;
  }): Promise<UserProfile>;
}

export interface DataRepository {
  readonly mode: 'mock' | 'real';
  listClubs(actor: AuthContext): Promise<Club[]>;
  getClubById(actor: AuthContext, clubId: string): Promise<Club | null>;
  updateClubConfig(actor: AuthContext, clubId: string, config: ClubConfig): Promise<Club>;
  listUsers(actor: AuthContext, clubId?: string): Promise<UserProfile[]>;
  listPlayers(actor: AuthContext, clubId: string): Promise<Player[]>;
  listMatches(actor: AuthContext, clubId: string): Promise<Match[]>;
  getMatchById(actor: AuthContext, matchId: string): Promise<Match | null>;
  getMatchVideo(actor: AuthContext, matchId: string): Promise<MatchVideo | null>;
  listMatchEvents(actor: AuthContext, matchId: string): Promise<MatchEvent[]>;
  listPlayerMatchStats(actor: AuthContext, matchId: string): Promise<PlayerMatchStats[]>;
}

export interface SignedUploadUrl {
  uploadUrl: string;
  storagePath: string;
  expiresAt: number;
}

export interface FileStore {
  readonly mode: 'mock' | 'real';
  createSignedUploadUrl(params: {
    clubId: string;
    matchId: string;
    fileName: string;
    contentType: string;
  }): Promise<SignedUploadUrl>;
  readFileText(storagePath: string): Promise<string>;
}

export interface VideoRangeResult {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  contentLength: number;
  rangeStart: number;
  rangeEnd: number;
  totalSize: number;
}

export interface VideoProvider {
  readonly mode: 'mock' | 'real';
  issueSignedStreamUrl(params: {
    actor: AuthContext;
    matchId: string;
    clubId: string;
    baseUrl: string;
  }): Promise<{ url: string; expiresAt: number }>;
  verifySignedStreamToken(token: string): {
    userId: string;
    clubId: string;
    matchId: string;
    exp: number;
  } | null;
  streamVideoRange(params: {
    driveFileId: string;
    rangeHeader?: string;
    maxChunkBytes?: number;
  }): Promise<VideoRangeResult>;
}
