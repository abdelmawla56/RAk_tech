import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  computeSetPiecesAnalytics,
  formatStatNumber,
  type MatchEvent,
  type Player,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

interface SetPiecesTabProps {
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

export function SetPiecesTab({ events, players, onSelectEvent }: SetPiecesTabProps) {
  const sp = useMemo(() => computeSetPiecesAnalytics(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const kpis = [
    { label: 'Total Set Pieces', value: formatStatNumber(sp.total) },
    { label: 'Corners', value: formatStatNumber(sp.corners) },
    { label: 'Free Kicks', value: formatStatNumber(sp.freeKicks) },
    { label: 'Throw-Ins', value: formatStatNumber(sp.throwIns) },
    { label: 'Set-Piece Shots', value: formatStatNumber(sp.shotsFromSetPieces) },
    { label: 'Set-Piece xG', value: formatStatNumber(sp.xgFromSetPieces, 2) },
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-7">
          <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
            Set-Piece Deliveries & Shots
          </h3>
          <FootballPitch>
            {sp.events.map((ev, idx) => {
              if (ev.startX === null || ev.startY === null) return null;
              const x1 = toPitchX(ev.startX);
              const y1 = toPitchY(ev.startY);
              const hasEnd = ev.endX !== null && ev.endY !== null;
              return (
                <g key={ev.id} className="cursor-pointer" onClick={() => onSelectEvent?.(ev)}>
                  {hasEnd && (
                    <motion.line
                      x1={x1}
                      y1={y1}
                      x2={toPitchX(ev.endX!)}
                      y2={toPitchY(ev.endY!)}
                      stroke="var(--color-accent)"
                      strokeWidth="0.65"
                      strokeDasharray="1.5 1"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.3, delay: idx * 0.04 }}
                    />
                  )}
                  <circle
                    cx={x1}
                    cy={y1}
                    r={1.6}
                    fill={ev.type === 'shot' ? '#10B981' : 'var(--color-accent)'}
                    stroke="#ffffff"
                    strokeWidth="0.4"
                  />
                </g>
              );
            })}
          </FootballPitch>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
            Set-Piece Event Log (click to play video)
          </h3>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {sp.events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent?.(ev)}
                className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-start text-xs hover:border-accent"
              >
                <div>
                  <span className="font-semibold text-[var(--color-text)]">
                    {ev.minute}&apos; · {ev.type.replace('_', ' ')}
                  </span>
                  <div className="text-[var(--color-text-muted)]">
                    {(playerMap.get(ev.playerId ?? '')?.fullName ?? '—').replace(' (Demo)', '')}
                  </div>
                </div>
                <span className="font-mono text-[var(--color-text-muted)]">
                  {ev.xg ? `xG ${formatStatNumber(ev.xg, 2)}` : ev.result ?? '—'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
