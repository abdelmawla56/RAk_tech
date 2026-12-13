import React from 'react';
import { motion } from 'framer-motion';
import type { MatchEvent } from '@raktech/shared';

interface GoalFrameProps {
  shots: ReadonlyArray<MatchEvent>;
  onSelectShot?: (shot: MatchEvent) => void;
}

function colorForResult(result: string | null): string {
  if (result === 'goal') return '#10B981';
  if (result === 'saved' || result === 'on_target') return '#38BDF8';
  if (result === 'blocked') return '#F59E0B';
  return '#94A3B8';
}

/**
 * Custom SVG Goal Frame visualization (7.32m x 2.44m aspect).
 * Plots shot placement by (goalY: 0..100 across mouth, goalZ: 0..100 height).
 */
export function GoalFrame({ shots, onSelectShot }: GoalFrameProps) {
  const placedShots = shots.filter(
    (s) => s.goalY !== null && s.goalZ !== null && Number.isFinite(s.goalY) && Number.isFinite(s.goalZ),
  );

  return (
    <div dir="ltr" className="pitch-ltr w-full select-none">
      <svg
        viewBox="0 0 120 52"
        className="h-auto w-full rounded-xl border border-border bg-slate-900"
        role="img"
        aria-label="Goal frame shot placement"
      >
        {/* Background grass strip */}
        <rect x="0" y="44" width="120" height="8" fill="#065f46" fillOpacity="0.45" />

        {/* Net grid inside goal (x: 14..106, y: 12..44) */}
        <g stroke="#ffffff" strokeOpacity="0.14" strokeWidth="0.35">
          {Array.from({ length: 14 }).map((_, i) => {
            const x = 14 + (i + 1) * (92 / 15);
            return <line key={`vx-${i}`} x1={x} y1="12" x2={x} y2="44" />;
          })}
          {Array.from({ length: 5 }).map((_, i) => {
            const y = 12 + (i + 1) * (32 / 6);
            return <line key={`hy-${i}`} x1="14" y1={y} x2="106" y2={y} />;
          })}
        </g>

        {/* Crossbar & Posts */}
        <path d="M 14 44 L 14 12 L 106 12 L 106 44" fill="none" stroke="#ffffff" strokeWidth="1.6" />
        <line x1="6" y1="44" x2="114" y2="44" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.6" />

        {/* Shot markers */}
        {placedShots.map((shot, index) => {
          const cx = 14 + (Math.max(-5, Math.min(105, shot.goalY!)) / 100) * 92;
          const cy = 44 - (Math.max(0, Math.min(115, shot.goalZ!)) / 100) * 32;
          const radius = 1.8 + Math.min(shot.xgot ?? shot.xg ?? 0.1, 0.8) * 3.2;
          return (
            <motion.circle
              key={shot.id}
              cx={cx}
              cy={cy}
              r={radius}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 0.9, scale: 1 }}
              transition={{ duration: 0.25, delay: index * 0.03 }}
              fill={colorForResult(shot.result)}
              stroke="#ffffff"
              strokeWidth="0.5"
              className="cursor-pointer"
              onClick={() => onSelectShot?.(shot)}
            >
              <title>
                {shot.minute}&apos; · {shot.result ?? 'shot'} · xG {(shot.xg ?? 0).toFixed(2)} · xGOT{' '}
                {(shot.xgot ?? 0).toFixed(2)}
              </title>
            </motion.circle>
          );
        })}
      </svg>
    </div>
  );
}
