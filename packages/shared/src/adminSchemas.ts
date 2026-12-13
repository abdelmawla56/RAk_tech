import { z } from 'zod';
import {
  ChangeRequestStatusSchema,
  ClubConfigSchema,
  RoleSchema,
} from './schemas.js';

export const CreateClubInputSchema = z.object({
  slug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, and hyphens'),
  name: z.string().min(1),
  maxUsers: z.number().int().min(1).max(500).default(10),
  driveFolderId: z.string().nullable().optional(),
  config: ClubConfigSchema,
});
export type CreateClubInput = z.infer<typeof CreateClubInputSchema>;

export const UpdateClubInputSchema = z.object({
  name: z.string().min(1).optional(),
  maxUsers: z.number().int().min(1).max(500).optional(),
  isActive: z.boolean().optional(),
  driveFolderId: z.string().nullable().optional(),
  config: ClubConfigSchema.optional(),
});
export type UpdateClubInput = z.infer<typeof UpdateClubInputSchema>;

export const InviteUserInputSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  role: RoleSchema,
  clubId: z.string().uuid().nullable(),
});
export type InviteUserInput = z.infer<typeof InviteUserInputSchema>;

export const UpdateUserStatusInputSchema = z.object({
  isActive: z.boolean(),
});
export type UpdateUserStatusInput = z.infer<typeof UpdateUserStatusInputSchema>;

export const SignedUploadRequestSchema = z.object({
  clubId: z.string().uuid(),
  matchId: z.string().min(1),
  fileName: z.string().min(1).max(200),
  contentType: z.string().min(1).default('text/csv'),
});
export type SignedUploadRequest = z.infer<typeof SignedUploadRequestSchema>;

/**
 * Required match upload metadata. Saving is blocked if any required field is empty.
 */
export const MatchIngestInputSchema = z.object({
  clubId: z.string().uuid(),
  matchDate: z.string().min(1, 'Match date is required'),
  season: z.string().min(1, 'Season is required').default('2025/26'),
  competition: z.string().min(1, 'Competition is required'),
  round: z.string().min(1, 'Round is required'),
  opponentName: z.string().min(1, 'Opponent name is required'),
  isHome: z.boolean().default(true),
  fullTimeGoalsFor: z.number().int().min(0),
  fullTimeGoalsAgainst: z.number().int().min(0),
  halfTimeGoalsFor: z.number().int().min(0),
  halfTimeGoalsAgainst: z.number().int().min(0),
  driveFileId: z.string().min(1, 'Drive file ID is required'),
  firstHalfOffsetSec: z.number().min(0).default(0),
  secondHalfOffsetSec: z.number().min(0).default(2700),
  eventsStoragePath: z.string().min(1, 'events.csv upload is required'),
  metadataStoragePath: z.string().min(1, 'metadata.csv upload is required'),
});
export type MatchIngestInput = z.infer<typeof MatchIngestInputSchema>;

export const ValidationSeveritySchema = z.enum(['error', 'warning']);
export type ValidationSeverity = z.infer<typeof ValidationSeveritySchema>;

export const ValidationIssueSchema = z.object({
  code: z.string(),
  severity: ValidationSeveritySchema,
  category: z.enum([
    'required_fields',
    'attack_direction',
    'totals_consistency',
    'impossible_values',
    'unmatched_players',
  ]),
  message: z.string(),
  rowNumber: z.number().int().optional(),
});
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const ValidationReportSchema = z.object({
  canPublish: z.boolean(),
  attackDirection: z.object({
    firstHalf: z.string().nullable(),
    secondHalf: z.string().nullable(),
    valid: z.boolean(),
  }),
  totals: z.object({
    totalEvents: z.number().int().min(0),
    matchedEvents: z.number().int().min(0),
    unmatchedPlayers: z.array(z.string()),
    goalsInEvents: z.number().int().min(0),
    expectedGoalsFor: z.number().int().min(0),
    sumPlayerPasses: z.number().int().min(0),
    totalPassEvents: z.number().int().min(0),
    totalsMatch: z.boolean(),
  }),
  errors: z.array(ValidationIssueSchema),
  warnings: z.array(ValidationIssueSchema),
});
export type ValidationReport = z.infer<typeof ValidationReportSchema>;

export const UpdateChangeRequestInputSchema = z.object({
  status: ChangeRequestStatusSchema,
  adminNote: z.string().max(2000).nullable().optional(),
});
export type UpdateChangeRequestInput = z.infer<typeof UpdateChangeRequestInputSchema>;

export const CreateChangeRequestInputSchema = z.object({
  matchId: z.string().uuid().nullable().optional(),
  category: z.string().min(1).max(80),
  description: z.string().min(5).max(2000),
});
export type CreateChangeRequestInput = z.infer<typeof CreateChangeRequestInputSchema>;
