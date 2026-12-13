import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeIntervalMomentum,
  computePassingAnalytics,
  computeShootingAnalytics,
  formatStatNumber,
  type Match,
  type MatchEvent,
  type Player,
} from '@raktech/shared';

interface OverviewTabProps {
  match: Match;
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

export function OverviewTab({ match, events, players, onSelectEvent }: OverviewTabProps) {
  const passing = useMemo(() => computePassingAnalytics(events), [events]);
  const shooting = useMemo(() => computeShootingAnalytics(events), [events]);
  const momentum = useMemo(() => computeIntervalMomentum(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const keyEvents = useMemo(
    () =>
      events
        .filter((e) => e.type === 'shot' && (e.result === 'goal' || (e.xg ?? 0) >= 0.2))
        .sort((a, b) => a.minute - b.minute),
    [events],
  );

  const kpis = [
    {
      label: 'Full-Time Score',
      value: `${formatStatNumber(match.fullTimeGoalsFor)} - ${formatStatNumber(match.fullTimeGoalsAgainst)}`,
      sub: `HT ${formatStatNumber(match.halfTimeGoalsFor)} - ${formatStatNumber(match.halfTimeGoalsAgainst)}`,
    },
    {
      label: 'xG',
      value: formatStatNumber(shooting.totalXg, 2),
      sub: `xGOT ${formatStatNumber(shooting.totalXgot, 2)}`,
    },
    {
      label: 'Shots (On Target)',
      value: `${formatStatNumber(shooting.totalShots)} (${formatStatNumber(shooting.onTarget)})`,
      sub: `xG / Shot ${formatStatNumber(shooting.xgPerShot, 2)}`,
    },
    {
      label: 'Pass Accuracy',
      value: `${formatStatNumber(passing.accuracyPct, 1)}%`,
      sub: `${formatStatNumber(passing.completed)} / ${formatStatNumber(passing.attempted)}`,
    },
    {
      label: 'Progressive Passes',
      value: formatStatNumber(passing.progressive),
      sub: `Key Passes: ${formatStatNumber(passing.keyPasses)}`,
    },
    {
      label: 'Zone 14 / Box Entries',
      value: `${formatStatNumber(passing.zone14)} / ${formatStatNumber(passing.boxEntries)}`,
      sub: `Crosses: ${formatStatNumber(passing.crosses)}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-5">
            <div className="text-xs font-medium text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--color-text)]">
              {k.value}
            </div>
            <div className="mt-1 text-xs text-[var(--color-text-muted)]">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 15-Minute xG Momentum Chart */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-7">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            xG by 15-Minute Interval
          </h3>
          <div className="mt-4 h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={momentum} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="interval" tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="xg" name="xG" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* High-Value Match Moments */}
        <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            Key Attacking Moments (xG ≥ 0.20 / Goals)
          </h3>
          <div className="mt-4 space-y-2.5">
            {keyEvents.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No high-xG events recorded.</p>
            ) : (
              keyEvents.map((ev) => {
                const player = ev.playerId ? playerMap.get(ev.playerId) : null;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent?.(ev)}
                    className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-muted/40 px-3.5 py-2.5 text-start transition-colors hover:border-accent"
                  >
                    <div>
                      <div className="text-sm font-medium text-[var(--color-text)]">
                        {ev.minute}&apos; · {player?.fullName ?? 'Unknown'}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        {ev.result === 'goal' ? 'GOAL' : ev.result ?? 'Shot'} · xG{' '}
                        {formatStatNumber(ev.xg, 2)} · xGOT {formatStatNumber(ev.xgot, 2)}
                      </div>
                    </div>
                    <span
                      className={[
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        ev.result === 'goal'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-surface-muted text-[var(--color-text-muted)]',
                      ].join(' ')}
                    >
                      {ev.minute}&apos;
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
