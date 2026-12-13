import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  computeAveragePositions,
  filterEventsByWindow,
  formatStatNumber,
  TIME_WINDOWS,
  type MatchEvent,
  type Player,
  type TimeWindowKey,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

interface AveragePositionsTabProps {
  events: MatchEvent[];
  players: Player[];
}

export function AveragePositionsTab({ events, players }: AveragePositionsTabProps) {
  const [windowKey, setWindowKey] = useState<TimeWindowKey>('all');

  const { positions, shape } = useMemo(() => {
    const filtered = filterEventsByWindow(events, windowKey);
    return computeAveragePositions(filtered, players);
  }, [events, players, windowKey]);

  const shapeCards = [
    { label: 'Team Depth', value: `${formatStatNumber(shape.teamDepthMeters, 1)} m` },
    { label: 'Team Width', value: `${formatStatNumber(shape.teamWidthMeters, 1)} m` },
    { label: 'DEF ↔ MID', value: `${formatStatNumber(shape.defToMidMeters, 1)} m` },
    { label: 'MID ↔ ATT', value: `${formatStatNumber(shape.midToAttMeters, 1)} m` },
    { label: 'DEF ↔ ATT', value: `${formatStatNumber(shape.defToAttMeters, 1)} m` },
  ];

  return (
    <div className="space-y-5">
      {/* Time Interval Selector (Full, Half, 15-min intervals) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-surface p-2">
        {TIME_WINDOWS.map((w) => {
          const active = windowKey === w.key;
          return (
            <button
              key={w.key}
              type="button"
              onClick={() => setWindowKey(w.key)}
              className={[
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-[var(--color-text-muted)] hover:bg-surface-muted hover:text-[var(--color-text)]',
              ].join(' ')}
            >
              {w.label}
            </button>
          );
        })}
      </div>

      {/* Team Shape Metrics */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {shapeCards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{c.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Pitch with smoothly gliding players between 15-min intervals */}
      <div className="rounded-xl border border-border bg-surface p-4">
        <FootballPitch>
          {/* Dashed Tactical Line Guides (DEF / MID / ATT) */}
          {(['DEF', 'MID', 'ATT'] as const).map((lineKey) => {
            const lx = shape.avgLineX[lineKey];
            if (lx <= 0) return null;
            const px = toPitchX(lx);
            return (
              <motion.g
                key={lineKey}
                animate={{ x: px }}
                transition={{ duration: 0.4, ease: 'easeInOut' }}
              >
                <line
                  x1={0}
                  y1={2}
                  x2={0}
                  y2={66}
                  stroke="#ffffff"
                  strokeOpacity="0.28"
                  strokeWidth="0.35"
                  strokeDasharray="1.8 1.8"
                />
                <text
                  x={0}
                  y={4.2}
                  textAnchor="middle"
                  fill="#ffffff"
                  fillOpacity="0.7"
                  fontSize="2.1"
                  fontWeight="600"
                >
                  {lineKey}
                </text>
              </motion.g>
            );
          })}

          {/* Gliding Player Nodes */}
          {positions.map((p) => {
            const cx = toPitchX(p.avgX);
            const cy = toPitchY(p.avgY);
            return (
              <motion.g
                key={p.playerId}
                initial={false}
                animate={{ x: cx, y: cy }}
                transition={{ duration: 0.42, ease: 'easeInOut' }}
              >
                <circle
                  cx={0}
                  cy={0}
                  r={2.5}
                  fill={p.line === 'GK' ? '#0F172A' : 'var(--color-accent)'}
                  stroke="#ffffff"
                  strokeWidth="0.55"
                />
                <text
                  x={0}
                  y={0.85}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="2.2"
                  fontWeight="700"
                >
                  {p.shirtNumber ?? '?'}
                </text>
                <text
                  x={0}
                  y={4.6}
                  textAnchor="middle"
                  fill="#ffffff"
                  fillOpacity="0.92"
                  fontSize="1.85"
                  fontWeight="500"
                >
                  {p.fullName.replace(' (Demo)', '').split(' ').slice(-1)[0]}
                </text>
                <title>
                  #{p.shirtNumber ?? '-'} {p.fullName} ({p.position ?? p.line}) · Touches:{' '}
                  {p.touchCount}
                </title>
              </motion.g>
            );
          })}
        </FootballPitch>
      </div>
    </div>
  );
}
