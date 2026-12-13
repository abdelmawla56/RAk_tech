import type { MatchEvent, Player } from './schemas.js';
import { calculatePassAccuracy, calculateTotalXg } from './stats.js';

export type TimeWindowKey =
  | 'all'
  | 'h1'
  | 'h2'
  | '0-15'
  | '15-30'
  | '30-45'
  | '45-60'
  | '60-75'
  | '75-90+';

export const TIME_WINDOWS: ReadonlyArray<{ key: TimeWindowKey; label: string }> = [
  { key: 'all', label: 'Full Match' },
  { key: 'h1', label: '1st Half' },
  { key: 'h2', label: '2nd Half' },
  { key: '0-15', label: "0–15'" },
  { key: '15-30', label: "15–30'" },
  { key: '30-45', label: "30–45'" },
  { key: '45-60', label: "45–60'" },
  { key: '60-75', label: "60–75'" },
  { key: '75-90+', label: "75–90+'" },
];

export function filterEventsByWindow(
  events: ReadonlyArray<MatchEvent>,
  windowKey: TimeWindowKey,
): MatchEvent[] {
  if (windowKey === 'all') return [...events];
  if (windowKey === 'h1') return events.filter((e) => e.half === 1);
  if (windowKey === 'h2') return events.filter((e) => e.half >= 2);
  if (windowKey === '0-15') return events.filter((e) => e.half === 1 && e.minute < 15);
  if (windowKey === '15-30') return events.filter((e) => e.half === 1 && e.minute >= 15 && e.minute < 30);
  if (windowKey === '30-45') return events.filter((e) => e.half === 1 && e.minute >= 30);
  if (windowKey === '45-60') return events.filter((e) => e.half >= 2 && e.minute < 60);
  if (windowKey === '60-75') return events.filter((e) => e.half >= 2 && e.minute >= 60 && e.minute < 75);
  return events.filter((e) => e.half >= 2 && e.minute >= 75);
}

/** Zone classification helpers on normalized 0..100 pitch (left-to-right attack) */
export function isInZone14(x: number | null, y: number | null): boolean {
  if (x === null || y === null) return false;
  return x >= 66 && x <= 83 && y >= 33 && y <= 67;
}

export function isInHalfSpace(x: number | null, y: number | null): boolean {
  if (x === null || y === null) return false;
  if (x < 50) return false;
  const inLeftHalfSpace = y >= 18 && y < 33;
  const inRightHalfSpace = y > 67 && y <= 82;
  return inLeftHalfSpace || inRightHalfSpace;
}

export function isInPenaltyBox(x: number | null, y: number | null): boolean {
  if (x === null || y === null) return false;
  return x >= 83 && y >= 21 && y <= 79;
}

export function isCrossEvent(ev: MatchEvent): boolean {
  if (ev.type !== 'pass') return false;
  if (ev.flags.isCross) return true;
  if (ev.startX === null || ev.startY === null || ev.endX === null || ev.endY === null) return false;
  const fromWide = ev.startX >= 70 && (ev.startY <= 20 || ev.startY >= 80);
  return fromWide && isInPenaltyBox(ev.endX, ev.endY);
}

export interface PlayerAveragePosition {
  playerId: string;
  fullName: string;
  shirtNumber: number | null;
  position: string | null;
  line: 'GK' | 'DEF' | 'MID' | 'ATT';
  avgX: number;
  avgY: number;
  touchCount: number;
}

export interface TeamShapeMetrics {
  teamDepthMeters: number;
  teamWidthMeters: number;
  defToMidMeters: number;
  midToAttMeters: number;
  defToAttMeters: number;
  avgLineX: {
    DEF: number;
    MID: number;
    ATT: number;
  };
}

export function classifyPlayerLine(position: string | null): 'GK' | 'DEF' | 'MID' | 'ATT' {
  const pos = (position ?? '').toUpperCase();
  if (pos === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'DEF'].includes(pos)) return 'DEF';
  if (['ST', 'CF', 'LW', 'RW', 'FW', 'ATT'].includes(pos)) return 'ATT';
  return 'MID';
}

/**
 * Computes each player's average (x, y) touch position and team shape metrics
 * (depth, width, and DEF-MID / MID-ATT / DEF-ATT line distances in meters,
 * assuming standard 105m × 68m pitch).
 */
export function computeAveragePositions(
  events: ReadonlyArray<MatchEvent>,
  players: ReadonlyArray<Player>,
): { positions: PlayerAveragePosition[]; shape: TeamShapeMetrics } {
  const accum = new Map<string, { sumX: number; sumY: number; count: number }>();

  for (const ev of events) {
    if (!ev.playerId || ev.startX === null || ev.startY === null) continue;
    const prev = accum.get(ev.playerId) ?? { sumX: 0, sumY: 0, count: 0 };
    prev.sumX += ev.startX;
    prev.sumY += ev.startY;
    prev.count += 1;
    accum.set(ev.playerId, prev);
  }

  const positions: PlayerAveragePosition[] = [];
  for (const player of players) {
    const agg = accum.get(player.id);
    if (!agg || agg.count === 0) continue;
    positions.push({
      playerId: player.id,
      fullName: player.fullName,
      shirtNumber: player.shirtNumber,
      position: player.position,
      line: classifyPlayerLine(player.position),
      avgX: Math.round((agg.sumX / agg.count) * 10) / 10,
      avgY: Math.round((agg.sumY / agg.count) * 10) / 10,
      touchCount: agg.count,
    });
  }

  const outfield = positions.filter((p) => p.line !== 'GK');
  const xs = outfield.map((p) => p.avgX);
  const ys = outfield.map((p) => p.avgY);

  const depthPct = xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : 0;
  const widthPct = ys.length >= 2 ? Math.max(...ys) - Math.min(...ys) : 0;

  const avgOf = (line: 'DEF' | 'MID' | 'ATT') => {
    const group = outfield.filter((p) => p.line === line);
    if (group.length === 0) return 0;
    return group.reduce((a, p) => a + p.avgX, 0) / group.length;
  };

  const defX = avgOf('DEF');
  const midX = avgOf('MID');
  const attX = avgOf('ATT');

  const toMetersX = (pct: number) => Math.round(pct * 1.05 * 10) / 10;
  const toMetersY = (pct: number) => Math.round(pct * 0.68 * 10) / 10;

  return {
    positions,
    shape: {
      teamDepthMeters: toMetersX(depthPct),
      teamWidthMeters: toMetersY(widthPct),
      defToMidMeters: defX > 0 && midX > 0 ? toMetersX(Math.abs(midX - defX)) : 0,
      midToAttMeters: midX > 0 && attX > 0 ? toMetersX(Math.abs(attX - midX)) : 0,
      defToAttMeters: defX > 0 && attX > 0 ? toMetersX(Math.abs(attX - defX)) : 0,
      avgLineX: {
        DEF: Math.round(defX * 10) / 10,
        MID: Math.round(midX * 10) / 10,
        ATT: Math.round(attX * 10) / 10,
      },
    },
  };
}

export type PassCategoryFilter =
  | 'all'
  | 'progressive'
  | 'key'
  | 'zone14'
  | 'halfSpaces'
  | 'box'
  | 'crosses';

export interface PassLink {
  fromPlayerId: string;
  toPlayerId: string;
  count: number;
}

export interface PassingSummary {
  attempted: number;
  completed: number;
  accuracyPct: number;
  progressive: number;
  keyPasses: number;
  zone14: number;
  halfSpaces: number;
  boxEntries: number;
  crosses: number;
  links: PassLink[];
  matrix: Record<string, Record<string, number>>;
}

export function filterPassesByCategory(
  events: ReadonlyArray<MatchEvent>,
  category: PassCategoryFilter,
): MatchEvent[] {
  const passes = events.filter((e) => e.type === 'pass');
  if (category === 'all') return passes;
  if (category === 'progressive') return passes.filter((e) => Boolean(e.flags.isProgressive));
  if (category === 'key') return passes.filter((e) => Boolean(e.flags.isKeyPass));
  if (category === 'zone14') return passes.filter((e) => isInZone14(e.endX, e.endY));
  if (category === 'halfSpaces') return passes.filter((e) => isInHalfSpace(e.endX, e.endY));
  if (category === 'box') return passes.filter((e) => isInPenaltyBox(e.endX, e.endY));
  return passes.filter((e) => isCrossEvent(e));
}

export function computePassingAnalytics(events: ReadonlyArray<MatchEvent>): PassingSummary {
  const passes = events.filter((e) => e.type === 'pass');
  let completed = 0;
  let progressive = 0;
  let keyPasses = 0;
  let zone14 = 0;
  let halfSpaces = 0;
  let boxEntries = 0;
  let crosses = 0;

  const linkCounts = new Map<string, number>();
  const matrix: Record<string, Record<string, number>> = {};

  for (const p of passes) {
    const isComplete = p.result === 'complete' || p.result === 'success';
    if (isComplete) completed++;
    if (p.flags.isProgressive) progressive++;
    if (p.flags.isKeyPass) keyPasses++;
    if (isInZone14(p.endX, p.endY)) zone14++;
    if (isInHalfSpace(p.endX, p.endY)) halfSpaces++;
    if (isInPenaltyBox(p.endX, p.endY)) boxEntries++;
    if (isCrossEvent(p)) crosses++;

    const receiverId =
      typeof p.raw.receiverId === 'string' && p.raw.receiverId.length > 0 ? p.raw.receiverId : null;
    if (isComplete && p.playerId && receiverId && p.playerId !== receiverId) {
      const key = `${p.playerId}::${receiverId}`;
      linkCounts.set(key, (linkCounts.get(key) ?? 0) + 1);
      if (!matrix[p.playerId]) matrix[p.playerId] = {};
      matrix[p.playerId]![receiverId] = (matrix[p.playerId]![receiverId] ?? 0) + 1;
    }
  }

  const links: PassLink[] = Array.from(linkCounts.entries())
    .map(([key, count]) => {
      const [fromPlayerId, toPlayerId] = key.split('::');
      return { fromPlayerId: fromPlayerId!, toPlayerId: toPlayerId!, count };
    })
    .sort((a, b) => b.count - a.count);

  return {
    attempted: passes.length,
    completed,
    accuracyPct: calculatePassAccuracy(completed, passes.length),
    progressive,
    keyPasses,
    zone14,
    halfSpaces,
    boxEntries,
    crosses,
    links,
    matrix,
  };
}

export interface ShootingSummary {
  totalShots: number;
  goals: number;
  onTarget: number;
  offTarget: number;
  blocked: number;
  totalXg: number;
  totalXgot: number;
  xgPerShot: number;
  shots: MatchEvent[];
}

export function computeShootingAnalytics(events: ReadonlyArray<MatchEvent>): ShootingSummary {
  const shots = events.filter((e) => e.type === 'shot');
  let goals = 0;
  let onTarget = 0;
  let offTarget = 0;
  let blocked = 0;
  let totalXgot = 0;

  for (const s of shots) {
    if (s.result === 'goal') {
      goals++;
      onTarget++;
    } else if (s.result === 'saved' || s.result === 'on_target') {
      onTarget++;
    } else if (s.result === 'blocked') {
      blocked++;
    } else {
      offTarget++;
    }
    if (s.xgot !== null && Number.isFinite(s.xgot)) {
      totalXgot += s.xgot;
    }
  }

  const totalXg = calculateTotalXg(shots);
  const roundedXgot = Math.round(totalXgot * 100) / 100;
  const xgPerShot = shots.length > 0 ? Math.round((totalXg / shots.length) * 100) / 100 : 0;

  return {
    totalShots: shots.length,
    goals,
    onTarget,
    offTarget,
    blocked,
    totalXg,
    totalXgot: roundedXgot,
    xgPerShot,
    shots,
  };
}

export interface IntervalMomentumPoint {
  interval: string;
  xg: number;
  passes: number;
  boxEntries: number;
}

export function computeIntervalMomentum(events: ReadonlyArray<MatchEvent>): IntervalMomentumPoint[] {
  const buckets: Array<{ key: TimeWindowKey; label: string }> = [
    { key: '0-15', label: "0-15'" },
    { key: '15-30', label: "15-30'" },
    { key: '30-45', label: "30-45'" },
    { key: '45-60', label: "45-60'" },
    { key: '60-75', label: "60-75'" },
    { key: '75-90+', label: "75-90+'" },
  ];

  return buckets.map((b) => {
    const slice = filterEventsByWindow(events, b.key);
    const passes = slice.filter((e) => e.type === 'pass');
    return {
      interval: b.label,
      xg: calculateTotalXg(slice.filter((e) => e.type === 'shot')),
      passes: passes.length,
      boxEntries: passes.filter((e) => isInPenaltyBox(e.endX, e.endY)).length,
    };
  });
}
