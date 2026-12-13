import type { MatchEvent, Player, PlayerMatchStats } from './schemas.js';
import { calculatePassAccuracy, calculatePer90, calculateTotalXg, safePercentage } from './stats.js';

export interface SetPiecesSummary {
  total: number;
  corners: number;
  freeKicks: number;
  throwIns: number;
  penalties: number;
  shotsFromSetPieces: number;
  xgFromSetPieces: number;
  events: MatchEvent[];
}

export function computeSetPiecesAnalytics(events: ReadonlyArray<MatchEvent>): SetPiecesSummary {
  const spEvents = events.filter(
    (e) =>
      Boolean(e.flags.isSetPiece) ||
      ['corner', 'free_kick', 'throw_in', 'penalty'].includes(e.type),
  );

  let corners = 0;
  let freeKicks = 0;
  let throwIns = 0;
  let penalties = 0;

  for (const e of spEvents) {
    const sub = String(e.raw.setPieceType ?? e.type).toLowerCase();
    if (sub === 'corner') corners++;
    else if (sub === 'free_kick') freeKicks++;
    else if (sub === 'throw_in') throwIns++;
    else if (sub === 'penalty') penalties++;
  }

  const spShots = spEvents.filter((e) => e.type === 'shot' || e.type === 'penalty');
  return {
    total: spEvents.length,
    corners,
    freeKicks,
    throwIns,
    penalties,
    shotsFromSetPieces: spShots.length,
    xgFromSetPieces: calculateTotalXg(spShots),
    events: spEvents,
  };
}

export interface DefenceSummary {
  duelsTotal: number;
  duelsWon: number;
  duelSuccessPct: number;
  tackles: number;
  interceptions: number;
  pressures: number;
  recoveries: number;
  highRecoveries: number;
  losses: number;
  clearances: number;
  events: MatchEvent[];
}

const DEFENCE_TYPES = new Set([
  'duel',
  'tackle',
  'interception',
  'pressure',
  'pressing',
  'recovery',
  'loss',
  'clearance',
]);

export function computeDefenceAnalytics(events: ReadonlyArray<MatchEvent>): DefenceSummary {
  const defEvents = events.filter((e) => DEFENCE_TYPES.has(e.type));

  let duelsTotal = 0;
  let duelsWon = 0;
  let tackles = 0;
  let interceptions = 0;
  let pressures = 0;
  let recoveries = 0;
  let highRecoveries = 0;
  let losses = 0;
  let clearances = 0;

  for (const e of defEvents) {
    if (e.type === 'duel') {
      duelsTotal++;
      if (e.result === 'won' || e.result === 'success') duelsWon++;
    } else if (e.type === 'tackle') {
      tackles++;
    } else if (e.type === 'interception') {
      interceptions++;
    } else if (e.type === 'pressure' || e.type === 'pressing') {
      pressures++;
    } else if (e.type === 'recovery') {
      recoveries++;
      if (e.startX !== null && e.startX >= 60) highRecoveries++;
    } else if (e.type === 'loss') {
      losses++;
    } else if (e.type === 'clearance') {
      clearances++;
    }
  }

  return {
    duelsTotal,
    duelsWon,
    duelSuccessPct: safePercentage(duelsWon, duelsTotal, 1),
    tackles,
    interceptions,
    pressures,
    recoveries,
    highRecoveries,
    losses,
    clearances,
    events: defEvents,
  };
}

export interface DribblesAndFoulsSummary {
  dribblesAttempted: number;
  dribblesCompleted: number;
  dribbleSuccessPct: number;
  foulsWon: number;
  foulsCommitted: number;
  yellowCards: number;
  redCards: number;
  events: MatchEvent[];
}

export function computeDribblesAndFoulsAnalytics(
  events: ReadonlyArray<MatchEvent>,
): DribblesAndFoulsSummary {
  const relevant = events.filter((e) =>
    ['dribble', 'foul_won', 'foul_committed', 'foul'].includes(e.type),
  );

  let dribblesAttempted = 0;
  let dribblesCompleted = 0;
  let foulsWon = 0;
  let foulsCommitted = 0;
  let yellowCards = 0;
  let redCards = 0;

  for (const e of relevant) {
    if (e.type === 'dribble') {
      dribblesAttempted++;
      if (e.result === 'complete' || e.result === 'success' || e.result === 'won') {
        dribblesCompleted++;
      }
    } else if (e.type === 'foul_won') {
      foulsWon++;
    } else if (e.type === 'foul_committed' || e.type === 'foul') {
      foulsCommitted++;
      if (e.result === 'yellow_card') yellowCards++;
      if (e.result === 'red_card') redCards++;
    }
  }

  return {
    dribblesAttempted,
    dribblesCompleted,
    dribbleSuccessPct: safePercentage(dribblesCompleted, dribblesAttempted, 1),
    foulsWon,
    foulsCommitted,
    yellowCards,
    redCards,
    events: relevant,
  };
}

export interface PitchZoneCell {
  zoneNumber: number; // 1..18
  col: number; // 0..5 (left-to-right)
  row: number; // 0..2 (top-to-bottom)
  count: number;
  pct: number;
}

/**
 * Computes the 18-zone (6 columns × 3 rows) pitch activity grid on normalized 0..100 coordinates.
 */
export function compute18ZoneDensity(events: ReadonlyArray<MatchEvent>): PitchZoneCell[] {
  const counts = new Array<number>(18).fill(0);
  let total = 0;

  for (const e of events) {
    if (e.startX === null || e.startY === null) continue;
    const col = Math.min(5, Math.max(0, Math.floor((e.startX / 100) * 6)));
    const row = Math.min(2, Math.max(0, Math.floor((e.startY / 100) * 3)));
    const idx = row * 6 + col;
    counts[idx] = (counts[idx] ?? 0) + 1;
    total++;
  }

  const cells: PitchZoneCell[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const idx = row * 6 + col;
      const count = counts[idx] ?? 0;
      cells.push({
        zoneNumber: idx + 1,
        col,
        row,
        count,
        pct: safePercentage(count, total, 1),
      });
    }
  }
  return cells;
}

export interface PlayerRadarAxis {
  metric: string;
  value: number; // 0..100 normalized
}

export interface PlayerProfileSummary {
  player: Player;
  matchesPlayed: number;
  minutesPlayed: number;
  goals: number;
  xg: number;
  xgPer90: number;
  passAccuracyPct: number;
  progressivePassesPer90: number;
  keyPassesPer90: number;
  duelSuccessPct: number;
  recoveriesPer90: number;
  estimatedDistanceKm: number;
  distancePer90Km: number;
  heatmap18: PitchZoneCell[];
  radar: PlayerRadarAxis[];
}

export function computePlayerProfileSummary(
  player: Player,
  playerEvents: ReadonlyArray<MatchEvent>,
  statsRows: ReadonlyArray<PlayerMatchStats>,
): PlayerProfileSummary {
  const minutesPlayed = statsRows.reduce((a, s) => a + s.minutesPlayed, 0);
  const passesAttempted = statsRows.reduce((a, s) => a + s.passesAttempted, 0);
  const passesCompleted = statsRows.reduce((a, s) => a + s.passesCompleted, 0);
  const progressivePasses = statsRows.reduce((a, s) => a + s.progressivePasses, 0);
  const keyPasses = statsRows.reduce((a, s) => a + s.keyPasses, 0);
  const goals = statsRows.reduce((a, s) => a + s.goals, 0);
  const xg = Math.round(statsRows.reduce((a, s) => a + s.xg, 0) * 100) / 100;
  const duelsWon = statsRows.reduce((a, s) => a + s.duelsWon, 0);
  const duelsTotal = statsRows.reduce((a, s) => a + s.duelsTotal, 0);
  const recoveries = statsRows.reduce((a, s) => a + s.recoveries, 0);
  const estimatedDistanceKm =
    Math.round(statsRows.reduce((a, s) => a + s.estimatedDistanceKm, 0) * 10) / 10;

  const passAccuracyPct = calculatePassAccuracy(passesCompleted, passesAttempted);
  const xgPer90 = calculatePer90(xg, minutesPlayed, 2);
  const progressivePassesPer90 = calculatePer90(progressivePasses, minutesPlayed, 2);
  const keyPassesPer90 = calculatePer90(keyPasses, minutesPlayed, 2);
  const duelSuccessPct = safePercentage(duelsWon, duelsTotal, 1);
  const recoveriesPer90 = calculatePer90(recoveries, minutesPlayed, 2);
  const distancePer90Km = calculatePer90(estimatedDistanceKm, minutesPlayed, 1);

  const clamp100 = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

  const radar: PlayerRadarAxis[] = [
    { metric: 'Pass Acc %', value: clamp100(passAccuracyPct) },
    { metric: 'Progression', value: clamp100((progressivePassesPer90 / 10) * 100) },
    { metric: 'Key Passes', value: clamp100((keyPassesPer90 / 4) * 100) },
    { metric: 'xG Per 90', value: clamp100((xgPer90 / 0.8) * 100) },
    { metric: 'Duels %', value: clamp100(duelSuccessPct) },
    { metric: 'Recoveries', value: clamp100((recoveriesPer90 / 10) * 100) },
  ];

  return {
    player,
    matchesPlayed: statsRows.length,
    minutesPlayed,
    goals,
    xg,
    xgPer90,
    passAccuracyPct,
    progressivePassesPer90,
    keyPassesPer90,
    duelSuccessPct,
    recoveriesPer90,
    estimatedDistanceKm,
    distancePer90Km,
    heatmap18: compute18ZoneDensity(playerEvents),
    radar,
  };
}
