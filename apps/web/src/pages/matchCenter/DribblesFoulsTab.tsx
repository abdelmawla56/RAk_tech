import React, { useMemo } from 'react';
import {
  computeDribblesAndFoulsAnalytics,
  formatStatNumber,
  type MatchEvent,
  type Player,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

interface DribblesFoulsTabProps {
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

export function DribblesFoulsTab({ events, players, onSelectEvent }: DribblesFoulsTabProps) {
  const df = useMemo(() => computeDribblesAndFoulsAnalytics(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const kpis = [
    {
      label: 'Dribbles Completed',
      value: `${formatStatNumber(df.dribblesCompleted)}/${formatStatNumber(df.dribblesAttempted)}`,
      sub: `${formatStatNumber(df.dribbleSuccessPct, 1)}%`,
    },
    { label: 'Fouls Won', value: formatStatNumber(df.foulsWon) },
    { label: 'Fouls Committed', value: formatStatNumber(df.foulsCommitted) },
    { label: 'Yellow / Red Cards', value: `${formatStatNumber(df.yellowCards)} / ${formatStatNumber(df.redCards)}` },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
            {k.sub && <div className="text-[11px] text-[var(--color-text-muted)]">{k.sub}</div>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-7">
          <FootballPitch>
            {df.events.map((ev) => {
              if (ev.startX === null || ev.startY === null) return null;
              const x1 = toPitchX(ev.startX);
              const y1 = toPitchY(ev.startY);
              const color =
                ev.type === 'dribble'
                  ? ev.result === 'complete'
                    ? '#10B981'
                    : '#94A3B8'
                  : ev.type === 'foul_won'
                    ? '#38BDF8'
                    : '#EF4444';
              return (
                <g key={ev.id} className="cursor-pointer" onClick={() => onSelectEvent?.(ev)}>
                  {ev.endX !== null && ev.endY !== null && (
                    <line
                      x1={x1}
                      y1={y1}
                      x2={toPitchX(ev.endX)}
                      y2={toPitchY(ev.endY)}
                      stroke={color}
                      strokeWidth="0.6"
                    />
                  )}
                  <circle cx={x1} cy={y1} r={1.6} fill={color} stroke="#ffffff" strokeWidth="0.4" />
                </g>
              );
            })}
          </FootballPitch>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
            Dribbles & Fouls Log
          </h3>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {df.events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent?.(ev)}
                className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-start text-xs hover:border-accent"
              >
                <div>
                  <span className="font-semibold capitalize text-[var(--color-text)]">
                    {ev.minute}&apos; · {ev.type.replace('_', ' ')}
                  </span>
                  <div className="text-[var(--color-text-muted)]">
                    {(playerMap.get(ev.playerId ?? '')?.fullName ?? '—').replace(' (Demo)', '')}
                  </div>
                </div>
                <span className="capitalize text-[var(--color-text-muted)]">
                  {ev.result?.replace('_', ' ') ?? '—'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
