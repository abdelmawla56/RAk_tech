import { describe, expect, it } from 'vitest';
import {
  compute18ZoneDensity,
  computeDefenceAnalytics,
  computeDribblesAndFoulsAnalytics,
  computePlayerProfileSummary,
  computeSetPiecesAnalytics,
  type MatchEvent,
  type Player,
  type PlayerMatchStats,
} from '../index.js';

const PLAYER: Player = {
  id: 'p1',
  clubId: 'c1',
  fullName: 'Emam Ashour',
  shirtNumber: 22,
  position: 'CM',
  isActive: true,
  createdAt: '',
};

const SAMPLE_EVENTS: MatchEvent[] = [
  {
    id: 'sp1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 1,
    minute: 14,
    second: 0,
    type: 'corner',
    result: 'complete',
    startX: 99,
    startY: 2,
    endX: 92,
    endY: 50,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: { isSetPiece: true },
    raw: { setPieceType: 'corner' },
  },
  {
    id: 'def1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 1,
    minute: 20,
    second: 5,
    type: 'recovery',
    result: 'success',
    startX: 72,
    startY: 40,
    endX: null,
    endY: null,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: {},
    raw: {},
  },
  {
    id: 'def2',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 1,
    minute: 28,
    second: 12,
    type: 'duel',
    result: 'won',
    startX: 55,
    startY: 50,
    endX: null,
    endY: null,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: {},
    raw: {},
  },
  {
    id: 'dr1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 2,
    minute: 55,
    second: 10,
    type: 'dribble',
    result: 'complete',
    startX: 64,
    startY: 32,
    endX: 74,
    endY: 36,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: {},
    raw: {},
  },
  {
    id: 'fl1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 2,
    minute: 70,
    second: 30,
    type: 'foul_won',
    result: null,
    startX: 78,
    startY: 44,
    endX: null,
    endY: null,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: {},
    raw: {},
  },
];

const STATS: PlayerMatchStats[] = [
  {
    id: 's1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    minutesPlayed: 90,
    passesAttempted: 60,
    passesCompleted: 54,
    progressivePasses: 8,
    keyPasses: 3,
    shots: 2,
    shotsOnTarget: 1,
    goals: 1,
    xg: 0.42,
    xgot: 0.65,
    duelsWon: 7,
    duelsTotal: 10,
    recoveries: 8,
    estimatedDistanceKm: 11.4,
  },
];

describe('Phase 5 pure analytics: Set Pieces, Defence, Dribbles/Fouls, 18 Zones, Player Profile', () => {
  it('computes set pieces, defence, and dribbles/fouls cleanly', () => {
    const sp = computeSetPiecesAnalytics(SAMPLE_EVENTS);
    expect(sp.total).toBe(1);
    expect(sp.corners).toBe(1);

    const def = computeDefenceAnalytics(SAMPLE_EVENTS);
    expect(def.recoveries).toBe(1);
    expect(def.highRecoveries).toBe(1);
    expect(def.duelSuccessPct).toBe(100);

    const df = computeDribblesAndFoulsAnalytics(SAMPLE_EVENTS);
    expect(df.dribblesCompleted).toBe(1);
    expect(df.dribbleSuccessPct).toBe(100);
    expect(df.foulsWon).toBe(1);
  });

  it('computes 18-zone pitch density grid summing to 100%', () => {
    const zones = compute18ZoneDensity(SAMPLE_EVENTS);
    expect(zones).toHaveLength(18);
    const totalCount = zones.reduce((a, z) => a + z.count, 0);
    expect(totalCount).toBe(SAMPLE_EVENTS.length);
  });

  it('computes player profile summary with radar and Per 90 metrics', () => {
    const profile = computePlayerProfileSummary(PLAYER, SAMPLE_EVENTS, STATS);
    expect(profile.passAccuracyPct).toBe(90);
    expect(profile.xgPer90).toBe(0.42);
    expect(profile.distancePer90Km).toBe(11.4);
    expect(profile.radar).toHaveLength(6);
    expect(profile.heatmap18).toHaveLength(18);
  });
});
