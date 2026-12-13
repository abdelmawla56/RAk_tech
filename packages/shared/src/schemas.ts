import { z } from 'zod';

export const RoleSchema = z.enum(['ADMIN', 'TECH_STAFF', 'BOARDROOM']);
export type Role = z.infer<typeof RoleSchema>;

export const LocaleSchema = z.enum(['en', 'ar']);
export type Locale = z.infer<typeof LocaleSchema>;

export const ColorModeSchema = z.enum(['light', 'dark']);
export type ColorMode = z.infer<typeof ColorModeSchema>;

const HexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'Must be a valid hex color');

export const ClubConfigSchema = z.object({
  clubName: z.object({
    en: z.string().min(1),
    ar: z.string().min(1),
  }),
  shortName: z.object({
    en: z.string().min(1).max(12),
    ar: z.string().min(1).max(16),
  }),
  logoUrl: z.string().min(1),
  logoDarkUrl: z.string().min(1).optional(),
  theme: z.object({
    accentColor: HexColorSchema,
    accentHoverColor: HexColorSchema,
    accentForeground: HexColorSchema.default('#FFFFFF'),
  }),
  defaults: z
    .object({
      locale: LocaleSchema.default('en'),
      colorMode: ColorModeSchema.default('light'),
      videoSeekPaddingSec: z.number().int().min(0).max(30).default(5),
    })
    .default({}),
  features: z
    .object({
      boardroomEnabled: z.boolean().default(true),
      tacticalDrawingEnabled: z.boolean().default(true),
      pdfExportEnabled: z.boolean().default(true),
      aiInsightsEnabled: z.boolean().default(true),
    })
    .default({}),
});
export type ClubConfig = z.infer<typeof ClubConfigSchema>;

/** RakTech Sports brand palette used exclusively for Admin screens and platform chrome. */
export const RAKTECH_BRAND_THEME = {
  accentColor: '#0D9488',
  accentHoverColor: '#0F766E',
  accentForeground: '#FFFFFF',
} as const;

export const ClubSchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  maxUsers: z.number().int().min(1).max(500),
  isActive: z.boolean(),
  driveFolderId: z.string().nullable().optional(),
  config: ClubConfigSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Club = z.infer<typeof ClubSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(1),
  role: RoleSchema,
  clubId: z.string().uuid().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthSessionSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number().int(),
  user: UserProfileSchema,
  club: ClubSchema.nullable(),
  mode: z.enum(['mock', 'real']),
});
export type AuthSession = z.infer<typeof AuthSessionSchema>;

export const MatchStatusSchema = z.enum(['draft', 'published']);
export type MatchStatus = z.infer<typeof MatchStatusSchema>;

export const PlayerSchema = z.object({
  id: z.string().uuid(),
  clubId: z.string().uuid(),
  fullName: z.string().min(1),
  shirtNumber: z.number().int().min(1).max(99).nullable(),
  position: z.string().nullable(),
  isActive: z.boolean().default(true),
  createdAt: z.string(),
});
export type Player = z.infer<typeof PlayerSchema>;

export const MatchSchema = z.object({
  id: z.string().uuid(),
  clubId: z.string().uuid(),
  season: z.string().min(1),
  competition: z.string().min(1),
  round: z.string().min(1),
  matchDate: z.string().min(1),
  opponentName: z.string().min(1),
  isHome: z.boolean(),
  fullTimeGoalsFor: z.number().int().min(0),
  fullTimeGoalsAgainst: z.number().int().min(0),
  halfTimeGoalsFor: z.number().int().min(0),
  halfTimeGoalsAgainst: z.number().int().min(0),
  status: MatchStatusSchema,
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Match = z.infer<typeof MatchSchema>;

export const MatchVideoSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  clubId: z.string().uuid(),
  driveFileId: z.string().min(1),
  firstHalfOffsetSec: z.number().min(0),
  secondHalfOffsetSec: z.number().min(0),
  durationSec: z.number().min(0).nullable(),
  createdAt: z.string(),
});
export type MatchVideo = z.infer<typeof MatchVideoSchema>;

export const MatchEventSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  clubId: z.string().uuid(),
  playerId: z.string().uuid().nullable(),
  half: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  minute: z.number().int().min(0).max(150),
  second: z.number().int().min(0).max(59),
  type: z.string().min(1),
  result: z.string().nullable(),
  startX: z.number().min(0).max(100).nullable(),
  startY: z.number().min(0).max(100).nullable(),
  endX: z.number().min(0).max(100).nullable(),
  endY: z.number().min(0).max(100).nullable(),
  goalY: z.number().nullable(),
  goalZ: z.number().nullable(),
  xg: z.number().min(0).max(1).nullable(),
  xgot: z.number().min(0).max(1).nullable(),
  flags: z.record(z.boolean()).default({}),
  raw: z.record(z.unknown()).default({}),
});
export type MatchEvent = z.infer<typeof MatchEventSchema>;

export const PlayerMatchStatsSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  clubId: z.string().uuid(),
  playerId: z.string().uuid(),
  minutesPlayed: z.number().min(0).max(150),
  passesAttempted: z.number().int().min(0),
  passesCompleted: z.number().int().min(0),
  progressivePasses: z.number().int().min(0),
  keyPasses: z.number().int().min(0),
  shots: z.number().int().min(0),
  shotsOnTarget: z.number().int().min(0),
  goals: z.number().int().min(0),
  xg: z.number().min(0),
  xgot: z.number().min(0),
  duelsWon: z.number().int().min(0),
  duelsTotal: z.number().int().min(0),
  recoveries: z.number().int().min(0),
  estimatedDistanceKm: z.number().min(0),
});
export type PlayerMatchStats = z.infer<typeof PlayerMatchStatsSchema>;

export const AnnotationSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  clubId: z.string().uuid(),
  userId: z.string().uuid(),
  title: z.string().min(1).max(120),
  payload: z.record(z.unknown()),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Annotation = z.infer<typeof AnnotationSchema>;

export const AiInsightSchema = z.object({
  id: z.string().uuid(),
  matchId: z.string().uuid(),
  clubId: z.string().uuid(),
  category: z.string().min(1),
  contentEn: z.string().min(1),
  contentAr: z.string().min(1),
  approved: z.boolean(),
  approvedBy: z.string().uuid().nullable(),
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AiInsight = z.infer<typeof AiInsightSchema>;

export const ChangeRequestStatusSchema = z.enum(['open', 'in_review', 'resolved', 'rejected']);
export type ChangeRequestStatus = z.infer<typeof ChangeRequestStatusSchema>;

export const ChangeRequestSchema = z.object({
  id: z.string().uuid(),
  clubId: z.string().uuid(),
  matchId: z.string().uuid().nullable(),
  requestedBy: z.string().uuid(),
  category: z.string().min(1),
  description: z.string().min(5).max(2000),
  status: ChangeRequestStatusSchema,
  adminNote: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().email(),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const SetPasswordRequestSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type SetPasswordRequest = z.infer<typeof SetPasswordRequestSchema>;
