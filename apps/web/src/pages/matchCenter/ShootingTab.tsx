import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  computeShootingAnalytics,
  formatStatNumber,
  type MatchEvent,
  type Player,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';
import { GoalFrame } from '../../components/pitch/GoalFrame';

interface ShootingTabProps {
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

function shotColor(result: string | null): string {
  if (result === 'goal') return '#10B981';
  if (result === 'saved' || result === 'on_target') return '#38BDF8';
  if (result === 'blocked') return '#F59E0B';
  return '#94A3B8';
}

export function ShootingTab({ events, players, onSelectEvent }: ShootingTabProps) {
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'goal' | 'on_target' | 'off_target'>('all');

  const shooting = useMemo(() => computeShootingAnalytics(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const visibleShots = useMemo(() => {
    if (outcomeFilter === 'all') return shooting.shots;
    if (outcomeFilter === 'goal') return shooting.shots.filter((s) => s.result === 'goal');
    if (outcomeFilter === 'on_target') {
      return shooting.shots.filter(
        (s) => s.result === 'goal' || s.result === 'saved' || s.result === 'on_target',
      );
    }
    return shooting.shots.filter(
      (s) => s.result !== 'goal' && s.result !== 'saved' && s.result !== 'on_target',
    );
  }, [shooting.shots, outcomeFilter]);

  const kpis = [
    { label: 'Total Shots', value: formatStatNumber(shooting.totalShots) },
    { label: 'Goals', value: formatStatNumber(shooting.goals) },
    { label: 'On Target', value: formatStatNumber(shooting.onTarget) },
    { label: 'xG', value: formatStatNumber(shooting.totalXg, 2) },
    { label: 'xGOT', value: formatStatNumber(shooting.totalXgot, 2) },
    { label: 'xG / Shot', value: formatStatNumber(shooting.xgPerShot, 2) },
  ];

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Outcome filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['all', 'All Shots'],
            ['goal', 'Goals'],
            ['on_target', 'On Target'],
            ['off_target', 'Off / Blocked'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setOutcomeFilter(key)}
            className={[
              'rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors',
              outcomeFilter === key
                ? 'border-accent bg-accent text-accent-foreground'
                : 'border-border bg-surface text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Shot Map + Goal Frame side-by-side */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Shot Map (sized by xG)
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Goal
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Saved
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Blocked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Off
              </span>
            </div>
          </div>

          <FootballPitch halfPitchRight>
            {visibleShots.map((shot, idx) => {
              if (shot.startX === null || shot.startY === null) return null;
              const cx = toPitchX(shot.startX);
              const cy = toPitchY(shot.startY);
              const r = 1.2 + Math.min(shot.xg ?? 0.08, 0.7) * 3.5;
              return (
                <motion.circle
                  key={shot.id}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={shotColor(shot.result)}
                  stroke="#ffffff"
                  strokeWidth="0.4"
                  initial={{ opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 0.9, scale: 1 }}
                  transition={{ duration: 0.25, delay: idx * 0.03 }}
                  className="cursor-pointer"
                  onClick={() => onSelectEvent?.(shot)}
                >
                  <title>
                    {shot.minute}&apos; · {playerMap.get(shot.playerId ?? '')?.fullName ?? 'Player'}{' '}
                    · xG {formatStatNumber(shot.xg, 2)} · {shot.result ?? 'shot'}
                  </title>
                </motion.circle>
              );
            })}
          </FootballPitch>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-surface p-4 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            Goal Frame Placement (xGOT)
          </h3>
          <GoalFrame shots={visibleShots} onSelectShot={onSelectEvent} />

          {/* Shot Log Table */}
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-border bg-surface-muted/50 text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-3 py-2 text-start">Min</th>
                  <th className="px-3 py-2 text-start">Player</th>
                  <th className="px-3 py-2 text-start">Result</th>
                  <th className="px-3 py-2 text-end">xG</th>
                  <th className="px-3 py-2 text-end">xGOT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleShots.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onSelectEvent?.(s)}
                    className="cursor-pointer hover:bg-surface-muted/40"
                  >
                    <td className="px-3 py-2 font-medium">{s.minute}&apos;</td>
                    <td className="px-3 py-2">
                      {(playerMap.get(s.playerId ?? '')?.fullName ?? '—').replace(' (Demo)', '')}
                    </td>
                    <td className="px-3 py-2 capitalize">{s.result ?? '—'}</td>
                    <td className="px-3 py-2 text-end font-mono">{formatStatNumber(s.xg, 2)}</td>
                    <td className="px-3 py-2 text-end font-mono">{formatStatNumber(s.xgot, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
