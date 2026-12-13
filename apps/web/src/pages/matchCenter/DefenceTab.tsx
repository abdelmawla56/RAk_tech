import React, { useMemo, useState } from 'react';
import {
  computeDefenceAnalytics,
  formatStatNumber,
  type MatchEvent,
  type Player,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

interface DefenceTabProps {
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

const DEF_COLORS: Record<string, string> = {
  duel: '#38BDF8',
  tackle: '#10B981',
  interception: '#A855F7',
  pressure: '#F59E0B',
  pressing: '#F59E0B',
  recovery: '#14B8A6',
  loss: '#EF4444',
  clearance: '#94A3B8',
};

export function DefenceTab({ events, players, onSelectEvent }: DefenceTabProps) {
  const [filterType, setFilterType] = useState<string>('all');
  const def = useMemo(() => computeDefenceAnalytics(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const visibleEvents = useMemo(
    () => (filterType === 'all' ? def.events : def.events.filter((e) => e.type === filterType)),
    [def.events, filterType],
  );

  const kpis = [
    { label: 'Duels Won', value: `${formatStatNumber(def.duelsWon)}/${formatStatNumber(def.duelsTotal)}`, sub: `${formatStatNumber(def.duelSuccessPct, 1)}%` },
    { label: 'Tackles', value: formatStatNumber(def.tackles) },
    { label: 'Interceptions', value: formatStatNumber(def.interceptions) },
    { label: 'Pressing Actions', value: formatStatNumber(def.pressures) },
    { label: 'Recoveries (High)', value: `${formatStatNumber(def.recoveries)} (${formatStatNumber(def.highRecoveries)})` },
    { label: 'Clearances / Losses', value: `${formatStatNumber(def.clearances)} / ${formatStatNumber(def.losses)}` },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
            {k.sub && <div className="text-[11px] text-[var(--color-text-muted)]">{k.sub}</div>}
          </div>
        ))}
      </div>

      {/* Type filter */}
      <div className="flex flex-wrap gap-1.5">
        {['all', 'duel', 'tackle', 'interception', 'pressure', 'recovery', 'loss', 'clearance'].map(
          (t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilterType(t)}
              className={[
                'rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                filterType === t
                  ? 'border-accent bg-accent text-accent-foreground'
                  : 'border-border bg-surface text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
              ].join(' ')}
            >
              {t}
            </button>
          ),
        )}
      </div>

      <div className="rounded-xl border border-border bg-surface p-4">
        <FootballPitch>
          {visibleEvents.map((ev) => {
            if (ev.startX === null || ev.startY === null) return null;
            return (
              <circle
                key={ev.id}
                cx={toPitchX(ev.startX)}
                cy={toPitchY(ev.startY)}
                r={1.7}
                fill={DEF_COLORS[ev.type] ?? '#38BDF8'}
                stroke="#ffffff"
                strokeWidth="0.4"
                className="cursor-pointer"
                onClick={() => onSelectEvent?.(ev)}
              >
                <title>
                  {ev.minute}&apos; · {ev.type} ({ev.result ?? 'action'}) ·{' '}
                  {playerMap.get(ev.playerId ?? '')?.fullName ?? ''}
                </title>
              </circle>
            );
          })}
        </FootballPitch>
      </div>
    </div>
  );
}
