import { describe, expect, it } from 'vitest';
import {
  computeAveragePositions,
  computeIntervalMomentum,
  computePassingAnalytics,
  computeShootingAnalytics,
  filterEventsByWindow,
  filterPassesByCategory,
  isInHalfSpace,
  isInPenaltyBox,
  isInZone14,
  type MatchEvent,
  type Player,
} from '../index.js';

const PLAYERS: Player[] = [
  { id: 'p-gk', clubId: 'c1', fullName: 'GK', shirtNumber: 1, position: 'GK', isActive: true, createdAt: '' },
  { id: 'p-cb', clubId: 'c1', fullName: 'CB', shirtNumber: 4, position: 'CB', isActive: true, createdAt: '' },
  { id: 'p-cm', clubId: 'c1', fullName: 'CM', shirtNumber: 8, position: 'CM', isActive: true, createdAt: '' },
  { id: 'p-st', clubId: 'c1', fullName: 'ST', shirtNumber: 9, position: 'ST', isActive: true, createdAt: '' },
];

const EVENTS: MatchEvent[] = [
  {
    id: 'e1',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p-cb',
    half: 1,
    minute: 10,
    second: 0,
    type: 'pass',
    result: 'complete',
    startX: 30,
    startY: 40,
    endX: 55,
    endY: 45,
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: { isProgressive: true },
    raw: { receiverId: 'p-cm' },
  },
  {
    id: 'e2',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p-cm',
    half: 1,
    minute: 22,
    second: 30,
    type: 'pass',
    result: 'complete',
    startX: 58,
    startY: 50,
    endX: 75,
    endY: 50, // Zone 14
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: { isProgressive: true, isKeyPass: true },
    raw: { receiverId: 'p-st' },
  },
  {
    id: 'e3',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p-st',
    half: 2,
    minute: 62,
    second: 15,
    type: 'shot',
    result: 'goal',
    startX: 88,
    startY: 52,
    endX: 100,
    endY: 48,
    goalY: 48,
    goalZ: 0.6,
    xg: 0.38,
    xgot: 0.72,
    flags: {},
    raw: {},
  },
  {
    id: 'e4',
    matchId: 'm1',
    clubId: 'c1',
    playerId: 'p-cm',
    half: 2,
    minute: 78,
    second: 10,
    type: 'pass',
    result: 'complete',
    startX: 74,
    startY: 12,
    endX: 90,
    endY: 50, // Cross into box
    goalY: null,
    goalZ: null,
    xg: null,
    xgot: null,
    flags: { isCross: true },
    raw: { receiverId: 'p-st' },
  },
];

describe('Match Center pure tactical calculations', () => {
  it('classifies Zone 14, half spaces, and penalty box accurately', () => {
    expect(isInZone14(74, 50)).toBe(true);
    expect(isInZone14(40, 50)).toBe(false);
    expect(isInHalfSpace(65, 24)).toBe(true);
    expect(isInHalfSpace(65, 50)).toBe(false);
    expect(isInPenaltyBox(90, 50)).toBe(true);
  });

  it('filters events by half and 15-minute intervals', () => {
    expect(filterEventsByWindow(EVENTS, 'h1')).toHaveLength(2);
    expect(filterEventsByWindow(EVENTS, 'h2')).toHaveLength(2);
    expect(filterEventsByWindow(EVENTS, '0-15')).toHaveLength(1);
    expect(filterEventsByWindow(EVENTS, '60-75')).toHaveLength(1);
    expect(filterEventsByWindow(EVENTS, '75-90+')).toHaveLength(1);
  });

  it('computes average positions, team depth, width, and line distances', () => {
    const { positions, shape } = computeAveragePositions(EVENTS, PLAYERS);
    expect(positions.length).toBe(3); // GK had no events
    expect(shape.teamDepthMeters).toBeGreaterThan(0);
    expect(shape.defToMidMeters).toBeGreaterThan(0);
    expect(shape.midToAttMeters).toBeGreaterThan(0);
    expect(shape.defToAttMeters).toBeCloseTo(shape.defToMidMeters + shape.midToAttMeters, 0);
  });

  it('computes passing network, matrix, and category breakdowns', () => {
    const passing = computePassingAnalytics(EVENTS);
    expect(passing.attempted).toBe(3);
    expect(passing.completed).toBe(3);
    expect(passing.accuracyPct).toBe(100);
    expect(passing.progressive).toBe(2);
    expect(passing.keyPasses).toBe(1);
    expect(passing.zone14).toBe(1);
    expect(passing.boxEntries).toBe(1);
    expect(passing.crosses).toBe(1);
    expect(passing.matrix['p-cm']?.['p-st']).toBe(2);
    expect(filterPassesByCategory(EVENTS, 'zone14')).toHaveLength(1);
  });

  it('computes shooting analytics and 15-minute momentum', () => {
    const shooting = computeShootingAnalytics(EVENTS);
    expect(shooting.totalShots).toBe(1);
    expect(shooting.goals).toBe(1);
    expect(shooting.totalXg).toBe(0.38);
    expect(shooting.totalXgot).toBe(0.72);

    const momentum = computeIntervalMomentum(EVENTS);
    expect(momentum).toHaveLength(6);
    expect(momentum[4]?.xg).toBe(0.38);
  });
});
