import { describe, expect, it } from 'vitest';
import {
  computeBoardroomAnalytics,
  computeSeasonTimeline,
  filterSeasonMatches,
  type Match,
  type MatchEvent,
  type Player,
  type PlayerMatchStats,
} from '../index.js';

const MATCHES: Match[] = [
  {
    id: 'm1',
    clubId: 'c1',
    season: '2025/26',
    competition: 'League',
    round: 'Round 11',
    matchDate: '2025-12-20',
    opponentName: 'Opp A',
    isHome: true,
    fullTimeGoalsFor: 2,
    fullTimeGoalsAgainst: 1,
    halfTimeGoalsFor: 1,
    halfTimeGoalsAgainst: 0,
    status: 'published',
    publishedAt: '',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'm2',
    clubId: 'c1',
    season: '2025/26',
    competition: 'League',
    round: 'Round 12',
    matchDate: '2025-12-27',
    opponentName: 'Opp B',
    isHome: false,
    fullTimeGoalsFor: 1,
    fullTimeGoalsAgainst: 1,
    halfTimeGoalsFor: 0,
    halfTimeGoalsAgainst: 1,
    status: 'published',
    publishedAt: '',
    createdAt: '',
    updatedAt: '',
  },
];

const EVENTS: MatchEvent[] = [
  {
    id: 'e1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 1,
    minute: 10,
    second: 0,
    type: 'pass',
    result: 'complete',
    startX: 50,
    startY: 50,
    endX: 72,
    endY: 45,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: { isProgressive: true },
    raw: {},
  },
  {
    id: 'e2',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    half: 1,
    minute: 25,
    second: 0,
    type: 'shot',
    result: 'goal',
    startX: 88,
    startY: 50,
    endX: 100,
    endY: 50,
    goalY: 50,
    goalZ: 40,
    xg: 0.45,
    xgot: 0.7,
    flags: {},
    raw: {},
  },
  {
    id: 'e3',
    matchId: 'm2',
    clubId: 'c1',
    playerId: 'p1',
    half: 2,
    minute: 60,
    second: 0,
    type: 'recovery',
    result: 'success',
    startX: 70,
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
];

const PLAYERS: Player[] = [
  { id: 'p1', clubId: 'c1', fullName: 'Player 1', shirtNumber: 9, position: 'ST', isActive: true, createdAt: '' },
];

const STATS: PlayerMatchStats[] = [
  {
    id: 's1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p1',
    minutesPlayed: 90,
    passesAttempted: 20,
    passesCompleted: 16,
    progressivePasses: 3,
    keyPasses: 2,
    shots: 3,
    shotsOnTarget: 2,
    goals: 2,
    xg: 1.1,
    xgot: 1.4,
    duelsWon: 5,
    duelsTotal: 8,
    recoveries: 3,
    estimatedDistanceKm: 10.1,
  },
];

describe('Phase 6 pure analytics: Season timeline & Boardroom', () => {
  it('computes season timeline metrics and filters by lastN, round range, and chosen matches', () => {
    const timeline = computeSeasonTimeline(MATCHES, EVENTS);
    expect(timeline).toHaveLength(2);
    expect(timeline[0]?.finalThirdEntries).toBe(1);
    expect(timeline[0]?.xg).toBe(0.45);
    expect(timeline[1]?.highRecoveries).toBe(1);

    expect(filterSeasonMatches(timeline, { lastN: 1 })).toHaveLength(1);
    expect(filterSeasonMatches(timeline, { roundMin: 12 })).toHaveLength(1);
    expect(filterSeasonMatches(timeline, { chosenMatchIds: ['m1'] })).toHaveLength(1);
  });

  it('computes boardroom stability, actual vs expected, and squad efficiency', () => {
    const timeline = computeSeasonTimeline(MATCHES, EVENTS);
    const board = computeBoardroomAnalytics(timeline, PLAYERS, STATS);
    expect(board.wins).toBe(1);
    expect(board.draws).toBe(1);
    expect(board.actualGoalsFor).toBe(3);
    expect(board.expectedGoalsFor).toBe(0.45);
    expect(board.stabilityScore).toBeGreaterThanOrEqual(0);
    expect(board.squadEfficiency).toHaveLength(1);
  });
});
