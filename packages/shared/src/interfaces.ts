import type {
  AiInsight,
  Annotation,
  AuthSession,
  ChangeRequest,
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
import type {
  CreateChangeRequestInput,
  CreateClubInput,
  MatchIngestInput,
  UpdateChangeRequestInput,
  UpdateClubInput,
  ValidationReport,
} from './adminSchemas.js';
import type { SaveAnnotationInput } from './phase7.js';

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
  createClub(actor: AuthContext, input: CreateClubInput): Promise<Club>;
  updateClub(actor: AuthContext, clubId: string, input: UpdateClubInput): Promise<Club>;
  updateClubConfig(actor: AuthContext, clubId: string, config: ClubConfig): Promise<Club>;
  listUsers(actor: AuthContext, clubId?: string): Promise<UserProfile[]>;
  setUserActive(actor: AuthContext, userId: string, isActive: boolean): Promise<UserProfile>;
  listPlayers(actor: AuthContext, clubId: string): Promise<Player[]>;
  listMatches(actor: AuthContext, clubId: string): Promise<Match[]>;
  listAllMatches(actor: AuthContext, clubId?: string): Promise<Match[]>;
  getMatchById(actor: AuthContext, matchId: string): Promise<Match | null>;
  getMatchVideo(actor: AuthContext, matchId: string): Promise<MatchVideo | null>;
  listMatchEvents(actor: AuthContext, matchId: string): Promise<MatchEvent[]>;
  listPlayerMatchStats(actor: AuthContext, matchId: string): Promise<PlayerMatchStats[]>;
  createIngestedDraftMatch(
    actor: AuthContext,
    params: {
      input: MatchIngestInput;
      events: Array<Omit<MatchEvent, 'id' | 'matchId' | 'clubId'>>;
      playerStats: Array<Omit<PlayerMatchStats, 'id' | 'matchId' | 'clubId'>>;
      report: ValidationReport;
    },
  ): Promise<{ match: Match; report: ValidationReport }>;
  getMatchValidationReport(actor: AuthContext, matchId: string): Promise<ValidationReport | null>;
  publishMatch(actor: AuthContext, matchId: string): Promise<Match>;
  listChangeRequests(actor: AuthContext, clubId?: string): Promise<ChangeRequest[]>;
  createChangeRequest(actor: AuthContext, input: CreateChangeRequestInput): Promise<ChangeRequest>;
  updateChangeRequest(
    actor: AuthContext,
    requestId: string,
    input: UpdateChangeRequestInput,
  ): Promise<ChangeRequest>;
  listAnnotations(actor: AuthContext, matchId: string): Promise<Annotation[]>;
  saveAnnotation(actor: AuthContext, input: SaveAnnotationInput): Promise<Annotation>;
  deleteAnnotation(actor: AuthContext, annotationId: string): Promise<void>;
  listAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]>;
  generateAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]>;
  approveAiInsight(actor: AuthContext, insightId: string, approved: boolean): Promise<AiInsight>;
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
  saveFileText?(storagePath: string, content: string): Promise<void>;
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
