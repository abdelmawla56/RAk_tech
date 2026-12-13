import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

const MAX_RANGE_BYTES = 4 * 1024 * 1024; // ~4 MB Vercel Function cap

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable for APP_MODE=real: ${name}`);
  }
  return value;
}

function mapClubRow(row: Record<string, unknown>): Club {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    maxUsers: Number(row.max_users),
    isActive: Boolean(row.is_active),
    driveFolderId: row.drive_folder_id ? String(row.drive_folder_id) : null,
    config: row.config as ClubConfig,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapUserRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    role: row.role as Role,
    clubId: row.club_id ? String(row.club_id) : null,
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMatchRow(row: Record<string, unknown>): Match {
  return {
    id: String(row.id),
    clubId: String(row.club_id),
    season: String(row.season),
    competition: String(row.competition),
    round: String(row.round),
    matchDate: String(row.match_date),
    opponentName: String(row.opponent_name),
    isHome: Boolean(row.is_home),
    fullTimeGoalsFor: Number(row.full_time_goals_for),
    fullTimeGoalsAgainst: Number(row.full_time_goals_against),
    halfTimeGoalsFor: Number(row.half_time_goals_for),
    halfTimeGoalsAgainst: Number(row.half_time_goals_against),
    status: row.status as Match['status'],
    publishedAt: row.published_at ? String(row.published_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseAuthProvider implements AuthProvider {
  readonly mode = 'real' as const;
  private readonly adminClient: SupabaseClient;
  private readonly anonClient: SupabaseClient;

  constructor(url: string, anonKey: string, serviceRoleKey: string) {
    this.adminClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    this.anonClient = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  async loginWithPassword(email: string, password: string): Promise<AuthSession> {
    const { data, error } = await this.anonClient.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      throw new Error('INVALID_CREDENTIALS');
    }

    const context = await this.verifyToken(data.session.access_token);
    if (!context) {
      throw new Error('ACCOUNT_DISABLED');
    }

    return {
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
      user: context.user,
      club: context.club,
      mode: 'real',
    };
  }

  async verifyToken(accessToken: string): Promise<AuthContext | null> {
    const { data, error } = await this.adminClient.auth.getUser(accessToken);
    if (error || !data.user) return null;

    const { data: userRow, error: userErr } = await this.adminClient
      .from('users')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (userErr || !userRow || !userRow.is_active) return null;

    const user = mapUserRow(userRow as Record<string, unknown>);
    let club: Club | null = null;

    if (user.clubId) {
      const { data: clubRow, error: clubErr } = await this.adminClient
        .from('clubs')
        .select('*')
        .eq('id', user.clubId)
        .single();
      if (clubErr || !clubRow || !clubRow.is_active) return null;
      club = mapClubRow(clubRow as Record<string, unknown>);
    }

    return { user, club };
  }

  async requestPasswordReset(email: string): Promise<{ ok: true }> {
    const redirectTo = `${process.env.APP_BASE_URL ?? ''}/set-password`;
    await this.anonClient.auth.resetPasswordForEmail(email, { redirectTo });
    return { ok: true };
  }

  async setPassword(_token: string, _newPassword: string): Promise<{ ok: true }> {
    // In real Supabase mode, the web client exchanges the recovery/invite token directly with Supabase Auth
    return { ok: true };
  }

  async inviteUser(input: {
    email: string;
    fullName: string;
    role: Role;
    clubId: string | null;
  }): Promise<UserProfile> {
    const redirectTo = `${process.env.APP_BASE_URL ?? ''}/set-password`;
    const { data, error } = await this.adminClient.auth.admin.inviteUserByEmail(input.email, {
      redirectTo,
      data: { full_name: input.fullName, role: input.role, club_id: input.clubId },
    });
    if (error || !data.user) {
      throw new Error(error?.message ?? 'INVITE_FAILED');
    }

    const { data: row, error: insertErr } = await this.adminClient
      .from('users')
      .insert({
        id: data.user.id,
        email: input.email.trim().toLowerCase(),
        full_name: input.fullName,
        role: input.role,
        club_id: input.clubId,
        is_active: true,
      })
      .select('*')
      .single();

    if (insertErr || !row) {
      throw new Error(insertErr?.message ?? 'USER_PROFILE_INSERT_FAILED');
    }

    return mapUserRow(row as Record<string, unknown>);
  }
}

export class SupabaseDataRepository implements DataRepository {
  readonly mode = 'real' as const;
  private readonly adminClient: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.adminClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  private canReadClub(actor: AuthContext, clubId: string): boolean {
    if (!actor.user.isActive) return false;
    if (actor.user.role === 'ADMIN') return true;
    return actor.user.clubId === clubId;
  }

  async listClubs(actor: AuthContext): Promise<Club[]> {
    if (!actor.user.isActive) return [];
    let query = this.adminClient.from('clubs').select('*').order('name');
    if (actor.user.role !== 'ADMIN') {
      if (!actor.user.clubId) return [];
      query = query.eq('id', actor.user.clubId);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => mapClubRow(r as Record<string, unknown>));
  }

  async getClubById(actor: AuthContext, clubId: string): Promise<Club | null> {
    if (!this.canReadClub(actor, clubId)) return null;
    const { data, error } = await this.adminClient
      .from('clubs')
      .select('*')
      .eq('id', clubId)
      .single();
    if (error || !data) return null;
    return mapClubRow(data as Record<string, unknown>);
  }

  async createClub(actor: AuthContext, input: CreateClubInput): Promise<Club> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const { data, error } = await this.adminClient
      .from('clubs')
      .insert({
        slug: input.slug,
        name: input.name,
        max_users: input.maxUsers,
        drive_folder_id: input.driveFolderId ?? null,
        config: input.config,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'CREATE_CLUB_FAILED');
    return mapClubRow(data as Record<string, unknown>);
  }

  async updateClub(actor: AuthContext, clubId: string, input: UpdateClubInput): Promise<Club> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.maxUsers !== undefined) patch.max_users = input.maxUsers;
    if (input.isActive !== undefined) patch.is_active = input.isActive;
    if (input.driveFolderId !== undefined) patch.drive_folder_id = input.driveFolderId;
    if (input.config !== undefined) patch.config = input.config;

    const { data, error } = await this.adminClient
      .from('clubs')
      .update(patch)
      .eq('id', clubId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'UPDATE_FAILED');
    return mapClubRow(data as Record<string, unknown>);
  }

  async updateClubConfig(actor: AuthContext, clubId: string, config: ClubConfig): Promise<Club> {
    return this.updateClub(actor, clubId, { config });
  }

  async listUsers(actor: AuthContext, clubId?: string): Promise<UserProfile[]> {
    if (!actor.user.isActive) return [];
    let query = this.adminClient.from('users').select('*');
    if (actor.user.role === 'ADMIN') {
      if (clubId) query = query.eq('club_id', clubId);
    } else {
      query = query.eq('id', actor.user.id);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => mapUserRow(r as Record<string, unknown>));
  }

  async setUserActive(actor: AuthContext, userId: string, isActive: boolean): Promise<UserProfile> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    if (userId === actor.user.id && !isActive) throw new Error('CANNOT_DISABLE_SELF');
    const { data, error } = await this.adminClient
      .from('users')
      .update({ is_active: isActive })
      .eq('id', userId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'UPDATE_USER_FAILED');
    return mapUserRow(data as Record<string, unknown>);
  }

  async listPlayers(actor: AuthContext, clubId: string): Promise<Player[]> {
    if (!this.canReadClub(actor, clubId)) return [];
    const { data, error } = await this.adminClient
      .from('players')
      .select('*')
      .eq('club_id', clubId)
      .order('shirt_number');
    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      clubId: String(r.club_id),
      fullName: String(r.full_name),
      shirtNumber: r.shirt_number === null ? null : Number(r.shirt_number),
      position: r.position ? String(r.position) : null,
      isActive: Boolean(r.is_active),
      createdAt: String(r.created_at),
    }));
  }

  async listMatches(actor: AuthContext, clubId: string): Promise<Match[]> {
    if (!this.canReadClub(actor, clubId)) return [];
    let query = this.adminClient
      .from('matches')
      .select('*')
      .eq('club_id', clubId)
      .order('match_date', { ascending: false });
    if (actor.user.role !== 'ADMIN') {
      query = query.eq('status', 'published');
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => mapMatchRow(r as Record<string, unknown>));
  }

  async listAllMatches(actor: AuthContext, clubId?: string): Promise<Match[]> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    let query = this.adminClient.from('matches').select('*').order('match_date', { ascending: false });
    if (clubId) query = query.eq('club_id', clubId);
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => mapMatchRow(r as Record<string, unknown>));
  }

  async getMatchById(actor: AuthContext, matchId: string): Promise<Match | null> {
    const { data, error } = await this.adminClient
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .single();
    if (error || !data) return null;
    const match = mapMatchRow(data as Record<string, unknown>);
    if (!this.canReadClub(actor, match.clubId)) return null;
    if (actor.user.role !== 'ADMIN' && match.status !== 'published') return null;
    return match;
  }

  async getMatchVideo(actor: AuthContext, matchId: string): Promise<MatchVideo | null> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return null;
    const { data, error } = await this.adminClient
      .from('match_videos')
      .select('*')
      .eq('match_id', matchId)
      .single();
    if (error || !data) return null;
    return {
      id: String(data.id),
      matchId: String(data.match_id),
      clubId: String(data.club_id),
      driveFileId: String(data.drive_file_id),
      firstHalfOffsetSec: Number(data.first_half_offset_sec),
      secondHalfOffsetSec: Number(data.second_half_offset_sec),
      durationSec: data.duration_sec === null ? null : Number(data.duration_sec),
      createdAt: String(data.created_at),
    };
  }

  async listMatchEvents(actor: AuthContext, matchId: string): Promise<MatchEvent[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    const { data, error } = await this.adminClient
      .from('events')
      .select('*')
      .eq('match_id', matchId)
      .order('half')
      .order('minute')
      .order('second');
    if (error || !data) return [];
    return data.map((e) => ({
      id: String(e.id),
      matchId: String(e.match_id),
      clubId: String(e.club_id),
      playerId: e.player_id ? String(e.player_id) : null,
      half: Number(e.half) as 1 | 2 | 3 | 4,
      minute: Number(e.minute),
      second: Number(e.second),
      type: String(e.type),
      result: e.result ? String(e.result) : null,
      startX: e.start_x === null ? null : Number(e.start_x),
      startY: e.start_y === null ? null : Number(e.start_y),
      endX: e.end_x === null ? null : Number(e.end_x),
      endY: e.end_y === null ? null : Number(e.end_y),
      goalY: e.goal_y === null ? null : Number(e.goal_y),
      goalZ: e.goal_z === null ? null : Number(e.goal_z),
      xg: e.xg === null ? null : Number(e.xg),
      xgot: e.xgot === null ? null : Number(e.xgot),
      flags: (e.flags as Record<string, boolean>) ?? {},
      raw: (e.raw as Record<string, unknown>) ?? {},
    }));
  }

  async listPlayerMatchStats(actor: AuthContext, matchId: string): Promise<PlayerMatchStats[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    const { data, error } = await this.adminClient
      .from('player_match_stats')
      .select('*')
      .eq('match_id', matchId);
    if (error || !data) return [];
    return data.map((s) => ({
      id: String(s.id),
      matchId: String(s.match_id),
      clubId: String(s.club_id),
      playerId: String(s.player_id),
      minutesPlayed: Number(s.minutes_played),
      passesAttempted: Number(s.passes_attempted),
      passesCompleted: Number(s.passes_completed),
      progressivePasses: Number(s.progressive_passes),
      keyPasses: Number(s.key_passes),
      shots: Number(s.shots),
      shotsOnTarget: Number(s.shots_on_target),
      goals: Number(s.goals),
      xg: Number(s.xg),
      xgot: Number(s.xgot),
      duelsWon: Number(s.duels_won),
      duelsTotal: Number(s.duels_total),
      recoveries: Number(s.recoveries),
      estimatedDistanceKm: Number(s.estimated_distance_km),
    }));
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
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const { input } = params;
    const { data: matchRow, error: matchErr } = await this.adminClient
      .from('matches')
      .insert({
        club_id: input.clubId,
        season: input.season,
        competition: input.competition,
        round: input.round,
        match_date: input.matchDate,
        opponent_name: input.opponentName,
        is_home: input.isHome,
        full_time_goals_for: input.fullTimeGoalsFor,
        full_time_goals_against: input.fullTimeGoalsAgainst,
        half_time_goals_for: input.halfTimeGoalsFor,
        half_time_goals_against: input.halfTimeGoalsAgainst,
        status: 'draft',
      })
      .select('*')
      .single();

    if (matchErr || !matchRow) throw new Error(matchErr?.message ?? 'CREATE_MATCH_FAILED');
    const match = mapMatchRow(matchRow as Record<string, unknown>);

    await this.adminClient.from('match_videos').insert({
      match_id: match.id,
      club_id: input.clubId,
      drive_file_id: input.driveFileId,
      first_half_offset_sec: input.firstHalfOffsetSec,
      second_half_offset_sec: input.secondHalfOffsetSec,
    });

    if (params.events.length > 0) {
      await this.adminClient.from('events').insert(
        params.events.map((e) => ({
          match_id: match.id,
          club_id: input.clubId,
          player_id: e.playerId,
          half: e.half,
          minute: e.minute,
          second: e.second,
          type: e.type,
          result: e.result,
          start_x: e.startX,
          start_y: e.startY,
          end_x: e.endX,
          end_y: e.endY,
          goal_y: e.goalY,
          goal_z: e.goalZ,
          xg: e.xg,
          xgot: e.xgot,
          flags: e.flags,
          raw: e.raw,
        })),
      );
    }

    if (params.playerStats.length > 0) {
      await this.adminClient.from('player_match_stats').insert(
        params.playerStats.map((s) => ({
          match_id: match.id,
          club_id: input.clubId,
          player_id: s.playerId,
          minutes_played: s.minutesPlayed,
          passes_attempted: s.passesAttempted,
          passes_completed: s.passesCompleted,
          progressive_passes: s.progressivePasses,
          key_passes: s.keyPasses,
          shots: s.shots,
          shots_on_target: s.shotsOnTarget,
          goals: s.goals,
          xg: s.xg,
          xgot: s.xgot,
          duels_won: s.duelsWon,
          duels_total: s.duelsTotal,
          recoveries: s.recoveries,
          estimated_distance_km: s.estimatedDistanceKm,
        })),
      );
    }

    return { match, report: params.report };
  }

  async getMatchValidationReport(
    actor: AuthContext,
    matchId: string,
  ): Promise<ValidationReport | null> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const match = await this.getMatchById(actor, matchId);
    if (!match) return null;
    const [events, stats] = await Promise.all([
      this.listMatchEvents(actor, matchId),
      this.listPlayerMatchStats(actor, matchId),
    ]);
    const goalsInEvents = events.filter((e) => e.type === 'shot' && e.result === 'goal').length;
    const totalPassEvents = events.filter((e) => e.type === 'pass').length;
    const sumPlayerPasses = stats.reduce((a, s) => a + s.passesAttempted, 0);
    return {
      canPublish: events.length > 0,
      attackDirection: { firstHalf: 'L2R', secondHalf: 'R2L', valid: true },
      totals: {
        totalEvents: events.length,
        matchedEvents: events.filter((e) => e.playerId !== null).length,
        unmatchedPlayers: [],
        goalsInEvents,
        expectedGoalsFor: match.fullTimeGoalsFor,
        sumPlayerPasses,
        totalPassEvents,
        totalsMatch: goalsInEvents === match.fullTimeGoalsFor && sumPlayerPasses === totalPassEvents,
      },
      errors: [],
      warnings: [],
    };
  }

  async publishMatch(actor: AuthContext, matchId: string): Promise<Match> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const report = await this.getMatchValidationReport(actor, matchId);
    if (report && !report.canPublish) throw new Error('VALIDATION_BLOCKED');

    const { data, error } = await this.adminClient
      .from('matches')
      .update({ status: 'published', published_at: new Date().toISOString() })
      .eq('id', matchId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'PUBLISH_FAILED');
    return mapMatchRow(data as Record<string, unknown>);
  }

  async listChangeRequests(actor: AuthContext, clubId?: string): Promise<ChangeRequest[]> {
    if (!actor.user.isActive) return [];
    let query = this.adminClient
      .from('change_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (actor.user.role === 'ADMIN') {
      if (clubId) query = query.eq('club_id', clubId);
    } else if (actor.user.clubId) {
      query = query.eq('club_id', actor.user.clubId);
    } else {
      return [];
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      clubId: String(r.club_id),
      matchId: r.match_id ? String(r.match_id) : null,
      requestedBy: String(r.requested_by),
      category: String(r.category),
      description: String(r.description),
      status: r.status as ChangeRequest['status'],
      adminNote: r.admin_note ? String(r.admin_note) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  async createChangeRequest(
    actor: AuthContext,
    input: CreateChangeRequestInput,
  ): Promise<ChangeRequest> {
    if (!actor.user.isActive || actor.user.role !== 'TECH_STAFF' || !actor.user.clubId) {
      throw new Error('FORBIDDEN');
    }
    const { data, error } = await this.adminClient
      .from('change_requests')
      .insert({
        club_id: actor.user.clubId,
        match_id: input.matchId ?? null,
        requested_by: actor.user.id,
        category: input.category,
        description: input.description,
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'CREATE_REQUEST_FAILED');
    return {
      id: String(data.id),
      clubId: String(data.club_id),
      matchId: data.match_id ? String(data.match_id) : null,
      requestedBy: String(data.requested_by),
      category: String(data.category),
      description: String(data.description),
      status: data.status as ChangeRequest['status'],
      adminNote: data.admin_note ? String(data.admin_note) : null,
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async updateChangeRequest(
    actor: AuthContext,
    requestId: string,
    input: UpdateChangeRequestInput,
  ): Promise<ChangeRequest> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const { data, error } = await this.adminClient
      .from('change_requests')
      .update({
        status: input.status,
        admin_note: input.adminNote ?? null,
      })
      .eq('id', requestId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'UPDATE_REQUEST_FAILED');
    return {
      id: String(data.id),
      clubId: String(data.club_id),
      matchId: data.match_id ? String(data.match_id) : null,
      requestedBy: String(data.requested_by),
      category: String(data.category),
      description: String(data.description),
      status: data.status as ChangeRequest['status'],
      adminNote: data.admin_note ? String(data.admin_note) : null,
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async listAnnotations(actor: AuthContext, matchId: string): Promise<Annotation[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    let query = this.adminClient
      .from('annotations')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: false });
    if (actor.user.role !== 'ADMIN') {
      query = query.eq('user_id', actor.user.id);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      matchId: String(r.match_id),
      clubId: String(r.club_id),
      userId: String(r.user_id),
      title: String(r.title),
      payload: (r.payload as Record<string, unknown>) ?? {},
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  async saveAnnotation(actor: AuthContext, input: SaveAnnotationInput): Promise<Annotation> {
    if (!actor.user.isActive || actor.user.role !== 'TECH_STAFF' || !actor.user.clubId) {
      throw new Error('FORBIDDEN');
    }
    const match = await this.getMatchById(actor, input.matchId);
    if (!match || match.clubId !== actor.user.clubId) throw new Error('FORBIDDEN');

    const { data, error } = await this.adminClient
      .from('annotations')
      .insert({
        match_id: input.matchId,
        club_id: actor.user.clubId,
        user_id: actor.user.id,
        title: input.title,
        payload: { shapes: input.shapes },
      })
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'SAVE_ANNOTATION_FAILED');
    return {
      id: String(data.id),
      matchId: String(data.match_id),
      clubId: String(data.club_id),
      userId: String(data.user_id),
      title: String(data.title),
      payload: (data.payload as Record<string, unknown>) ?? {},
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  async deleteAnnotation(actor: AuthContext, annotationId: string): Promise<void> {
    let query = this.adminClient.from('annotations').delete().eq('id', annotationId);
    if (actor.user.role !== 'ADMIN') {
      query = query.eq('user_id', actor.user.id);
    }
    const { error } = await query;
    if (error) throw new Error(error.message);
  }

  async listAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]> {
    const match = await this.getMatchById(actor, matchId);
    if (!match) return [];
    let query = this.adminClient
      .from('ai_insights')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: false });
    if (actor.user.role !== 'ADMIN') {
      query = query.eq('approved', true);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map((r) => ({
      id: String(r.id),
      matchId: String(r.match_id),
      clubId: String(r.club_id),
      category: String(r.category),
      contentEn: String(r.content_en),
      contentAr: String(r.content_ar),
      approved: Boolean(r.approved),
      approvedBy: r.approved_by ? String(r.approved_by) : null,
      approvedAt: r.approved_at ? String(r.approved_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  async generateAiInsights(actor: AuthContext, matchId: string): Promise<AiInsight[]> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const match = await this.getMatchById(actor, matchId);
    if (!match) throw new Error('NOT_FOUND');
    const [events, players] = await Promise.all([
      this.listMatchEvents(actor, matchId),
      this.listPlayers(actor, match.clubId),
    ]);
    const drafts = generateStatGroundedInsights({ match, events, players });
    const { data, error } = await this.adminClient
      .from('ai_insights')
      .insert(
        drafts.map((d) => ({
          match_id: matchId,
          club_id: match.clubId,
          category: d.category,
          content_en: d.contentEn,
          content_ar: d.contentAr,
          approved: false,
        })),
      )
      .select('*');
    if (error || !data) throw new Error(error?.message ?? 'GENERATE_INSIGHTS_FAILED');
    return data.map((r) => ({
      id: String(r.id),
      matchId: String(r.match_id),
      clubId: String(r.club_id),
      category: String(r.category),
      contentEn: String(r.content_en),
      contentAr: String(r.content_ar),
      approved: Boolean(r.approved),
      approvedBy: r.approved_by ? String(r.approved_by) : null,
      approvedAt: r.approved_at ? String(r.approved_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  async approveAiInsight(
    actor: AuthContext,
    insightId: string,
    approved: boolean,
  ): Promise<AiInsight> {
    if (actor.user.role !== 'ADMIN' || !actor.user.isActive) throw new Error('FORBIDDEN');
    const { data, error } = await this.adminClient
      .from('ai_insights')
      .update({
        approved,
        approved_by: approved ? actor.user.id : null,
        approved_at: approved ? new Date().toISOString() : null,
      })
      .eq('id', insightId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'APPROVE_INSIGHT_FAILED');
    return {
      id: String(data.id),
      matchId: String(data.match_id),
      clubId: String(data.club_id),
      category: String(data.category),
      contentEn: String(data.content_en),
      contentAr: String(data.content_ar),
      approved: Boolean(data.approved),
      approvedBy: data.approved_by ? String(data.approved_by) : null,
      approvedAt: data.approved_at ? String(data.approved_at) : null,
      createdAt: String(data.created_at),
    };
  }
}

export class SupabaseFileStore implements FileStore {
  readonly mode = 'real' as const;
  private readonly adminClient: SupabaseClient;

  constructor(
    url: string,
    serviceRoleKey: string,
    private readonly bucket: string,
  ) {
    this.adminClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }

  async createSignedUploadUrl(params: {
    clubId: string;
    matchId: string;
    fileName: string;
    contentType: string;
  }): Promise<SignedUploadUrl> {
    const storagePath = `${params.clubId}/${params.matchId}/${Date.now()}-${params.fileName}`;
    const { data, error } = await this.adminClient.storage
      .from(this.bucket)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      throw new Error(error?.message ?? 'SIGNED_UPLOAD_URL_FAILED');
    }

    return {
      uploadUrl: data.signedUrl,
      storagePath,
      expiresAt: Math.floor(Date.now() / 1000) + 600,
    };
  }

  async readFileText(storagePath: string): Promise<string> {
    const { data, error } = await this.adminClient.storage.from(this.bucket).download(storagePath);
    if (error || !data) {
      throw new Error(error?.message ?? 'FILE_READ_FAILED');
    }
    return data.text();
  }
}

export class GoogleDriveVideoProvider implements VideoProvider {
  readonly mode = 'real' as const;
  private cachedAccessToken: { token: string; expiresAt: number } | null = null;

  constructor(
    private readonly serviceAccountEmail: string,
    private readonly privateKeyPem: string,
    private readonly signingSecret: string,
    private readonly ttlSeconds = 300,
  ) {}

  private signToken(payload: object): string {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.signingSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  async issueSignedStreamUrl(params: {
    actor: AuthContext;
    matchId: string;
    clubId: string;
    baseUrl: string;
  }): Promise<{ url: string; expiresAt: number }> {
    if (!params.actor.user.isActive) throw new Error('FORBIDDEN');
    if (params.actor.user.role !== 'ADMIN' && params.actor.user.clubId !== params.clubId) {
      throw new Error('FORBIDDEN');
    }
    const expiresAt = Math.floor(Date.now() / 1000) + this.ttlSeconds;
    const token = this.signToken({
      userId: params.actor.user.id,
      clubId: params.clubId,
      matchId: params.matchId,
      exp: expiresAt,
    });
    const cleanBase = params.baseUrl.replace(/\/$/, '');
    return {
      url: `${cleanBase}/api/video/stream?token=${encodeURIComponent(token)}`,
      expiresAt,
    };
  }

  verifySignedStreamToken(token: string) {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;
    const expected = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        userId: string;
        clubId: string;
        matchId: string;
        exp: number;
      };
      if (payload.exp < Math.floor(Date.now() / 1000)) return null;
      return payload;
    } catch {
      return null;
    }
  }

  private async getGoogleAccessToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.cachedAccessToken && this.cachedAccessToken.expiresAt > now + 60) {
      return this.cachedAccessToken.token;
    }

    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claims = Buffer.from(
      JSON.stringify({
        iss: this.serviceAccountEmail,
        scope: 'https://www.googleapis.com/auth/drive.readonly',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ).toString('base64url');

    const unsigned = `${header}.${claims}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    const signature = signer
      .sign(this.privateKeyPem.replace(/\\n/g, '\n'))
      .toString('base64url');

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
    });

    if (!res.ok) {
      throw new Error(`GOOGLE_AUTH_FAILED: ${res.status}`);
    }
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.cachedAccessToken = {
      token: json.access_token,
      expiresAt: now + json.expires_in,
    };
    return json.access_token;
  }

  async streamVideoRange(params: {
    driveFileId: string;
    rangeHeader?: string;
    maxChunkBytes?: number;
  }): Promise<VideoRangeResult> {
    const accessToken = await this.getGoogleAccessToken();
    const maxChunk = Math.min(params.maxChunkBytes ?? MAX_RANGE_BYTES, MAX_RANGE_BYTES);

    let start = 0;
    let requestedEnd: number | undefined;

    if (params.rangeHeader) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(params.rangeHeader.trim());
      if (match) {
        start = Number.parseInt(match[1] ?? '0', 10);
        if (match[2]) {
          requestedEnd = Number.parseInt(match[2], 10);
        }
      }
    }

    const cappedEnd =
      requestedEnd !== undefined ? Math.min(requestedEnd, start + maxChunk - 1) : start + maxChunk - 1;

    const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.driveFileId)}?alt=media`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Range: `bytes=${start}-${cappedEnd}`,
      },
    });

    if (!res.ok || !res.body) {
      throw new Error(`DRIVE_STREAM_FAILED: ${res.status}`);
    }

    const contentRange = res.headers.get('content-range') ?? '';
    const crMatch = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(contentRange);
    const rangeStart = crMatch ? Number.parseInt(crMatch[1]!, 10) : start;
    const rangeEnd = crMatch ? Number.parseInt(crMatch[2]!, 10) : cappedEnd;
    const totalSize = crMatch ? Number.parseInt(crMatch[3]!, 10) : rangeEnd + 1;

    return {
      stream: res.body,
      contentType: res.headers.get('content-type') ?? 'video/mp4',
      contentLength: rangeEnd - rangeStart + 1,
      rangeStart,
      rangeEnd,
      totalSize,
    };
  }
}

export function createRealProviders() {
  const supabaseUrl = requireEnv('SUPABASE_URL');
  const supabaseAnonKey = requireEnv('SUPABASE_ANON_KEY');
  const supabaseServiceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'raktech-uploads';
  const signingSecret = requireEnv('VIDEO_URL_SIGNING_SECRET');
  const ttlSeconds = Number(process.env.VIDEO_URL_TTL_SECONDS ?? '300');

  const googleEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '';
  const googleKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '';

  return {
    mode: 'real' as const,
    auth: new SupabaseAuthProvider(supabaseUrl, supabaseAnonKey, supabaseServiceRoleKey),
    repo: new SupabaseDataRepository(supabaseUrl, supabaseServiceRoleKey),
    files: new SupabaseFileStore(supabaseUrl, supabaseServiceRoleKey, bucket),
    video: new GoogleDriveVideoProvider(googleEmail, googleKey, signingSecret, ttlSeconds),
  };
}
