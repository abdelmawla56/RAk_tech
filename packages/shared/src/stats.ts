import type { MatchEvent } from './schemas.js';

/**
 * Safely formats a numeric metric so NaN, Infinity, null, or undefined are NEVER shown in the UI.
 */
export function formatStatNumber(
  value: number | null | undefined,
  decimals = 0,
  fallback = '—',
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return value.toFixed(decimals);
}

/**
 * Calculates a safe percentage (0..100). Returns 0 if denominator is 0 or invalid.
 */
export function safePercentage(numerator: number, denominator: number, decimals = 1): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  const pct = (numerator / denominator) * 100;
  const factor = 10 ** decimals;
  return Math.round(pct * factor) / factor;
}

/**
 * Calculates a Per 90 value. Returns 0 when minutesPlayed <= 0.
 */
export function calculatePer90(total: number, minutesPlayed: number, decimals = 2): number {
  if (!Number.isFinite(total) || !Number.isFinite(minutesPlayed) || minutesPlayed <= 0) {
    return 0;
  }
  const val = (total / minutesPlayed) * 90;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Calculates pass accuracy percentage from completed and attempted passes.
 */
export function calculatePassAccuracy(completed: number, attempted: number): number {
  if (attempted <= 0 || completed < 0) return 0;
  const clampedCompleted = Math.min(completed, attempted);
  return safePercentage(clampedCompleted, attempted, 1);
}

/**
 * Sums xG across a list of events safely.
 */
export function calculateTotalXg(events: ReadonlyArray<Pick<MatchEvent, 'xg'>>): number {
  const sum = events.reduce((acc, ev) => {
    if (ev.xg === null || ev.xg === undefined || !Number.isFinite(ev.xg)) {
      return acc;
    }
    return acc + ev.xg;
  }, 0);
  return Math.round(sum * 100) / 100;
}

/**
 * Calculates the exact video playback timestamp in seconds for an event:
 * `half offset + time in half - paddingSec` (clamped at >= 0).
 */
export function calculateVideoTimestamp(params: {
  half: 1 | 2 | 3 | 4;
  minute: number;
  second: number;
  firstHalfOffsetSec: number;
  secondHalfOffsetSec: number;
  paddingSec?: number;
}): number {
  const padding = params.paddingSec ?? 5;
  const isSecondHalf = params.half >= 2;
  const offset = isSecondHalf ? params.secondHalfOffsetSec : params.firstHalfOffsetSec;
  const minuteInHalf = isSecondHalf ? Math.max(0, params.minute - 45) : Math.max(0, params.minute);
  const secondsInHalf = minuteInHalf * 60 + Math.max(0, params.second);
  return Math.max(0, Math.floor(offset + secondsInHalf - padding));
}
