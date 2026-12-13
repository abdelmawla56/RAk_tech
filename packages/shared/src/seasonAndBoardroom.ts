import type { Match, MatchEvent, Player, PlayerMatchStats } from './schemas.js';
import { calculatePassAccuracy, calculateTotalXg, safePercentage } from './stats.js';

export interface SeasonMatchPoint {
  matchId: string;
  season: string;
  round: string;
  roundNumber: number;
  matchDate: string;
  opponentName: string;
  goalsFor: number;
  goalsAgainst: number;
  passAccuracyPct: number;
  progressivePasses: number;
  finalThirdEntries: number;
  xg: number;
  highRecoveries: number;
  pressing: number;
}

export interface SeasonFilter {
  season?: string;
  lastN?: number | null;
  roundMin?: number | null;
  roundMax?: number | null;
  chosenMatchIds?: string[];
}

export function extractRoundNumber(round: string): number {
  const m = /(\d+)/.exec(round);
  return m ? Number.parseInt(m[1]!, 10) : 0;
}

/**
 * Computes per-match trend metrics for the Season Dashboard timeline.
 */
export function computeSeasonTimeline(
  matches: ReadonlyArray<Match>,
  events: ReadonlyArray<MatchEvent>,
): SeasonMatchPoint[] {
  const eventsByMatch = new Map<string, MatchEvent[]>();
  for (const ev of events) {
    const arr = eventsByMatch.get(ev.matchId) ?? [];
    arr.push(ev);
    eventsByMatch.set(ev.matchId, arr);
  }

  return [...matches]
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate))
    .map((m) => {
      const mEvents = eventsByMatch.get(m.id) ?? [];
      const passes = mEvents.filter((e) => e.type === 'pass');
      const completedPasses = passes.filter(
        (e) => e.result === 'complete' || e.result === 'success',
      ).length;
      const progressivePasses = passes.filter((e) => Boolean(e.flags.isProgressive)).length;
      const finalThirdEntries = passes.filter(
        (e) => e.startX !== null && e.endX !== null && e.startX < 66 && e.endX >= 66,
      ).length;
      const shots = mEvents.filter((e) => e.type === 'shot');
      const xg = calculateTotalXg(shots);
      const highRecoveries = mEvents.filter(
        (e) => e.type === 'recovery' && e.startX !== null && e.startX >= 60,
      ).length;
      const pressing = mEvents.filter((e) => e.type === 'pressure' || e.type === 'pressing').length;

      return {
        matchId: m.id,
        season: m.season,
        round: m.round,
        roundNumber: extractRoundNumber(m.round),
        matchDate: m.matchDate,
        opponentName: m.opponentName,
        goalsFor: m.fullTimeGoalsFor,
        goalsAgainst: m.fullTimeGoalsAgainst,
        passAccuracyPct: calculatePassAccuracy(completedPasses, passes.length),
        progressivePasses,
        finalThirdEntries,
        xg,
        highRecoveries,
        pressing,
      };
    });
}

export function filterSeasonMatches(
  points: ReadonlyArray<SeasonMatchPoint>,
  filter: SeasonFilter,
): SeasonMatchPoint[] {
  let result = [...points];

  if (filter.season && filter.season !== 'ALL') {
    result = result.filter((p) => p.season === filter.season);
  }
  if (filter.roundMin !== undefined && filter.roundMin !== null) {
    result = result.filter((p) => p.roundNumber >= filter.roundMin!);
  }
  if (filter.roundMax !== undefined && filter.roundMax !== null) {
    result = result.filter((p) => p.roundNumber <= filter.roundMax!);
  }
  if (filter.chosenMatchIds && filter.chosenMatchIds.length > 0) {
    const chosen = new Set(filter.chosenMatchIds);
    result = result.filter((p) => chosen.has(p.matchId));
  }
  if (filter.lastN && filter.lastN > 0) {
    result = result.slice(-filter.lastN);
  }

  return result;
}

export interface BoardroomSummary {
  matchesCount: number;
  wins: number;
  draws: number;
  losses: number;
  actualGoalsFor: number;
  expectedGoalsFor: number;
  goalsVsXgDiff: number;
  avgPassAccuracyPct: number;
  stabilityScore: number; // 0..100 (higher = more consistent performance)
  actualVsExpectedSeries: Array<{
    label: string;
    actualGoals: number;
    expectedXg: number;
    passAccuracyPct: number;
  }>;
  squadEfficiency: Array<{
    playerId: string;
    fullName: string;
    position: string | null;
    minutesPlayed: number;
    goals: number;
    xg: number;
    passAccuracyPct: number;
    duelSuccessPct: number;
  }>;
}

/**
 * Computes executive Boardroom KPIs: performance stability, actual vs expected,
 * and squad efficiency.
 */
export function computeBoardroomAnalytics(
  points: ReadonlyArray<SeasonMatchPoint>,
  players: ReadonlyArray<Player>,
  stats: ReadonlyArray<PlayerMatchStats>,
): BoardroomSummary {
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let actualGoalsFor = 0;
  let expectedGoalsFor = 0;

  for (const p of points) {
    if (p.goalsFor > p.goalsAgainst) wins++;
    else if (p.goalsFor === p.goalsAgainst) draws++;
    else losses++;
    actualGoalsFor += p.goalsFor;
    expectedGoalsFor += p.xg;
  }

  expectedGoalsFor = Math.round(expectedGoalsFor * 100) / 100;
  const goalsVsXgDiff = Math.round((actualGoalsFor - expectedGoalsFor) * 100) / 100;

  const avgPassAccuracyPct =
    points.length > 0
      ? Math.round((points.reduce((a, p) => a + p.passAccuracyPct, 0) / points.length) * 10) / 10
      : 0;

  // Stability score (0..100) derived from standard deviation of pass accuracy + xG consistency
  let stabilityScore = 0;
  if (points.length === 1) {
    stabilityScore = 80;
  } else if (points.length > 1) {
    const meanPass = avgPassAccuracyPct;
    const variance =
      points.reduce((a, p) => a + (p.passAccuracyPct - meanPass) ** 2, 0) / points.length;
    const stdDev = Math.sqrt(variance);
    stabilityScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 2.5)));
  }

  const actualVsExpectedSeries = points.map((p) => ({
    label: `${p.round} (${p.opponentName.replace(' (Demo)', '').slice(0, 12)})`,
    actualGoals: p.goalsFor,
    expectedXg: p.xg,
    passAccuracyPct: p.passAccuracyPct,
  }));

  const statsByPlayer = new Map<string, PlayerMatchStats[]>();
  for (const s of stats) {
    const arr = statsByPlayer.get(s.playerId) ?? [];
    arr.push(s);
    statsByPlayer.set(s.playerId, arr);
  }

  const squadEfficiency = players
    .map((pl) => {
      const rows = statsByPlayer.get(pl.id) ?? [];
      const minutesPlayed = rows.reduce((a, r) => a + r.minutesPlayed, 0);
      const goals = rows.reduce((a, r) => a + r.goals, 0);
      const xg = Math.round(rows.reduce((a, r) => a + r.xg, 0) * 100) / 100;
      const passesAtt = rows.reduce((a, r) => a + r.passesAttempted, 0);
      const passesComp = rows.reduce((a, r) => a + r.passesCompleted, 0);
      const duelsWon = rows.reduce((a, r) => a + r.duelsWon, 0);
      const duelsTotal = rows.reduce((a, r) => a + r.duelsTotal, 0);
      return {
        playerId: pl.id,
        fullName: pl.fullName,
        position: pl.position,
        minutesPlayed,
        goals,
        xg,
        passAccuracyPct: calculatePassAccuracy(passesComp, passesAtt),
        duelSuccessPct: safePercentage(duelsWon, duelsTotal, 1),
      };
    })
    .filter((row) => row.minutesPlayed > 0)
    .sort((a, b) => b.xg + b.goals - (a.xg + a.goals));

  return {
    matchesCount: points.length,
    wins,
    draws,
    losses,
    actualGoalsFor,
    expectedGoalsFor,
    goalsVsXgDiff,
    avgPassAccuracyPct,
    stabilityScore,
    actualVsExpectedSeries,
    squadEfficiency,
  };
}
