import type { MatchEvent, Player } from '@raktech/shared';

interface LineupTemplate {
  id: string;
  name: string;
  shirt: number;
  position: string;
  baseX: number;
  baseY: number;
}

export const CLUB_A_LINEUP: LineupTemplate[] = [
  { id: '41111111-1111-4111-8111-000000000001', name: 'M. El-Shenawy (Demo)', shirt: 1, position: 'GK', baseX: 10, baseY: 50 },
  { id: '41111111-1111-4111-8111-000000000002', name: 'M. Hany (Demo)', shirt: 30, position: 'RB', baseX: 36, baseY: 84 },
  { id: '41111111-1111-4111-8111-000000000003', name: 'R. Rabia (Demo)', shirt: 5, position: 'CB', baseX: 29, baseY: 62 },
  { id: '41111111-1111-4111-8111-000000000004', name: 'Y. Ibrahim (Demo)', shirt: 6, position: 'CB', baseX: 28, baseY: 38 },
  { id: '41111111-1111-4111-8111-000000000005', name: 'Y. Attiat-Allah (Demo)', shirt: 18, position: 'LB', baseX: 40, baseY: 16 },
  { id: '41111111-1111-4111-8111-000000000006', name: 'M. Attia (Demo)', shirt: 13, position: 'CDM', baseX: 47, baseY: 50 },
  { id: '41111111-1111-4111-8111-111111111111', name: 'Emam Ashour (Demo)', shirt: 22, position: 'CM', baseX: 60, baseY: 34 },
  { id: '41111111-1111-4111-8111-000000000008', name: 'A. Koka (Demo)', shirt: 36, position: 'CM', baseX: 57, baseY: 66 },
  { id: '41111111-1111-4111-8111-000000000009', name: 'H. El-Shahat (Demo)', shirt: 14, position: 'LW', baseX: 74, baseY: 22 },
  { id: '41111111-1111-4111-8111-000000000010', name: 'T. Mohamed (Demo)', shirt: 29, position: 'RW', baseX: 73, baseY: 78 },
  { id: '41111111-1111-4111-8111-222222222222', name: 'Wessam Abou Ali (Demo)', shirt: 9, position: 'ST', baseX: 82, baseY: 50 },
];

export function buildClubADemoPlayers(clubId: string, now: string): Player[] {
  return CLUB_A_LINEUP.map((p) => ({
    id: p.id,
    clubId,
    fullName: p.name,
    shirtNumber: p.shirt,
    position: p.position,
    isActive: true,
    createdAt: now,
  }));
}

/**
 * Generates deterministic, realistic demo events across all 6 fifteen-minute intervals
 * so average positions glide realistically as the team presses higher/deeper.
 */
export function buildClubADemoEvents(matchId: string, clubId: string): MatchEvent[] {
  const events: MatchEvent[] = [];
  let seq = 1;

  // Shift X per 15-min interval so players visibly glide between intervals
  const intervalShifts = [
    { half: 1 as const, minBase: 3, dx: -4, dy: 0 },
    { half: 1 as const, minBase: 18, dx: 5, dy: -2 },
    { half: 1 as const, minBase: 33, dx: 2, dy: 2 },
    { half: 2 as const, minBase: 48, dx: 7, dy: -1 },
    { half: 2 as const, minBase: 63, dx: 3, dy: 2 },
    { half: 2 as const, minBase: 78, dx: -5, dy: 0 },
  ];

  const passPairs: Array<[number, number, boolean, boolean, boolean]> = [
    // [fromIdx, toIdx, isProgressive, isKeyPass, isCross]
    [0, 2, false, false, false],
    [2, 5, true, false, false],
    [3, 4, false, false, false],
    [4, 6, true, false, false],
    [5, 6, true, false, false],
    [5, 7, false, false, false],
    [1, 7, false, false, false],
    [7, 9, true, false, false],
    [6, 8, true, false, false],
    [6, 10, true, true, false],
    [8, 10, false, true, true],
    [9, 10, false, true, true],
  ];

  const clamp = (v: number, lo = 2, hi = 98) => Math.max(lo, Math.min(hi, Math.round(v * 10) / 10));

  for (const [idx, bucket] of intervalShifts.entries()) {
    for (const [pIdx, [fromI, toI, isProg, isKey, isCross]] of passPairs.entries()) {
      const fromP = CLUB_A_LINEUP[fromI]!;
      const toP = CLUB_A_LINEUP[toI]!;
      const startX = clamp(fromP.baseX + (fromI === 0 ? 0 : bucket.dx));
      const startY = clamp(fromP.baseY + bucket.dy);
      const endX = clamp(toP.baseX + (toI === 0 ? 0 : bucket.dx) + (isCross ? 6 : 0));
      const endY = clamp(toP.baseY + bucket.dy);

      events.push({
        id: `61111111-1111-4111-8111-${String(seq++).padStart(12, '0')}`,
        matchId,
        clubId,
        playerId: fromP.id,
        half: bucket.half,
        minute: bucket.minBase + (pIdx % 11),
        second: (pIdx * 7 + idx * 5) % 58,
        type: 'pass',
        result: (pIdx + idx) % 6 === 0 ? 'incomplete' : 'complete',
        startX,
        startY,
        endX,
        endY,
        goalY: null,
        goalZ: null,
        xg: null,
        xgot: null,
        flags: {
          isProgressive: isProg,
          isKeyPass: isKey,
          isCross,
        },
        raw: { receiverId: toP.id },
      });
    }
  }

  // Realistic shots with goal frame coordinates (goalY: 0..100 across mouth, goalZ: 0..100 height)
  const shotsData: Array<{
    playerIdx: number;
    half: 1 | 2;
    minute: number;
    second: number;
    result: string;
    startX: number;
    startY: number;
    goalY: number;
    goalZ: number;
    xg: number;
    xgot: number;
  }> = [
    { playerIdx: 10, half: 1, minute: 11, second: 22, result: 'saved', startX: 86, startY: 56, goalY: 32, goalZ: 45, xg: 0.21, xgot: 0.34 },
    { playerIdx: 6, half: 1, minute: 19, second: 45, result: 'blocked', startX: 78, startY: 42, goalY: 50, goalZ: 30, xg: 0.08, xgot: 0 },
    { playerIdx: 10, half: 1, minute: 23, second: 14, result: 'goal', startX: 89, startY: 48, goalY: 18, goalZ: 22, xg: 0.36, xgot: 0.74 },
    { playerIdx: 8, half: 1, minute: 38, second: 5, result: 'off_target', startX: 84, startY: 28, goalY: 92, goalZ: 88, xg: 0.14, xgot: 0 },
    { playerIdx: 9, half: 2, minute: 51, second: 40, result: 'saved', startX: 85, startY: 66, goalY: 74, goalZ: 55, xg: 0.19, xgot: 0.29 },
    { playerIdx: 6, half: 2, minute: 64, second: 12, result: 'goal', startX: 82, startY: 46, goalY: 82, goalZ: 76, xg: 0.24, xgot: 0.68 },
    { playerIdx: 10, half: 2, minute: 72, second: 30, result: 'saved', startX: 91, startY: 51, goalY: 46, goalZ: 62, xg: 0.41, xgot: 0.52 },
    { playerIdx: 7, half: 2, minute: 83, second: 18, result: 'off_target', startX: 76, startY: 58, goalY: 12, goalZ: 96, xg: 0.06, xgot: 0 },
  ];

  for (const s of shotsData) {
    const p = CLUB_A_LINEUP[s.playerIdx]!;
    events.push({
      id: `61111111-1111-4111-8111-${String(seq++).padStart(12, '0')}`,
      matchId,
      clubId,
      playerId: p.id,
      half: s.half,
      minute: s.minute,
      second: s.second,
      type: 'shot',
      result: s.result,
      startX: s.startX,
      startY: s.startY,
      endX: 100,
      endY: 50,
      goalY: s.goalY,
      goalZ: s.goalZ,
      xg: s.xg,
      xgot: s.xgot,
      flags: { isSetPiece: s.minute === 64 },
      raw: {},
    });
  }

  return events;
}
