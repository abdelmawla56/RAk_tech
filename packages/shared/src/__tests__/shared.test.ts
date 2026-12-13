import { describe, expect, it } from 'vitest';
import {
  ClubConfigSchema,
  calculatePassAccuracy,
  calculatePer90,
  calculateTotalXg,
  calculateVideoTimestamp,
  formatStatNumber,
  resolveAppMode,
  safePercentage,
} from '../index.js';

describe('resolveAppMode', () => {
  it('allows mock mode in local development', () => {
    expect(resolveAppMode({ APP_MODE: 'mock', NODE_ENV: 'development' })).toBe('mock');
  });

  it('allows real mode in production', () => {
    expect(resolveAppMode({ APP_MODE: 'real', NODE_ENV: 'production', VERCEL_ENV: 'production' })).toBe(
      'real',
    );
  });

  it('blocks mock mode when NODE_ENV=production', () => {
    expect(() => resolveAppMode({ APP_MODE: 'mock', NODE_ENV: 'production' })).toThrow(
      /SECURITY_VIOLATION/,
    );
  });

  it('blocks mock mode when VERCEL_ENV=production', () => {
    expect(() => resolveAppMode({ APP_MODE: 'mock', VERCEL_ENV: 'production' })).toThrow(
      /SECURITY_VIOLATION/,
    );
  });

  it('blocks mock mode when IS_PRODUCTION_DEPLOYMENT is true', () => {
    expect(() =>
      resolveAppMode({ APP_MODE: 'mock', IS_PRODUCTION_DEPLOYMENT: true }),
    ).toThrow(/SECURITY_VIOLATION/);
  });

  it('rejects invalid APP_MODE values', () => {
    expect(() => resolveAppMode({ APP_MODE: 'staging' })).toThrow(/Invalid APP_MODE/);
  });
});

describe('ClubConfigSchema', () => {
  it('validates a complete club config', () => {
    const parsed = ClubConfigSchema.parse({
      clubName: { en: 'Al-Ahly SC', ar: 'النادي الأهلي' },
      shortName: { en: 'AHL', ar: 'الأهلي' },
      logoUrl: '/demo/logos/club-a.svg',
      theme: {
        accentColor: '#C8102E',
        accentHoverColor: '#A50D26',
        accentForeground: '#FFFFFF',
      },
    });
    expect(parsed.defaults.videoSeekPaddingSec).toBe(5);
    expect(parsed.features.boardroomEnabled).toBe(true);
  });
});

describe('pure stat calculations', () => {
  it('never returns NaN, null, or undefined from formatStatNumber', () => {
    expect(formatStatNumber(undefined)).toBe('—');
    expect(formatStatNumber(null)).toBe('—');
    expect(formatStatNumber(Number.NaN)).toBe('—');
    expect(formatStatNumber(Number.POSITIVE_INFINITY)).toBe('—');
    expect(formatStatNumber(1.456, 2)).toBe('1.46');
  });

  it('computes safe percentages and pass accuracy', () => {
    expect(safePercentage(0, 0)).toBe(0);
    expect(calculatePassAccuracy(42, 50)).toBe(84);
    expect(calculatePassAccuracy(60, 50)).toBe(100);
  });

  it('computes Per 90 safely', () => {
    expect(calculatePer90(3, 0)).toBe(0);
    expect(calculatePer90(2, 45)).toBe(4);
  });

  it('sums xG safely', () => {
    expect(calculateTotalXg([{ xg: 0.12 }, { xg: null }, { xg: 0.45 }])).toBe(0.57);
  });

  it('calculates video timestamp with half offset and padding', () => {
    expect(
      calculateVideoTimestamp({
        half: 1,
        minute: 12,
        second: 30,
        firstHalfOffsetSec: 120,
        secondHalfOffsetSec: 3200,
        paddingSec: 5,
      }),
    ).toBe(865);

    expect(
      calculateVideoTimestamp({
        half: 2,
        minute: 50,
        second: 10,
        firstHalfOffsetSec: 120,
        secondHalfOffsetSec: 3200,
        paddingSec: 5,
      }),
    ).toBe(3505);
  });
});
