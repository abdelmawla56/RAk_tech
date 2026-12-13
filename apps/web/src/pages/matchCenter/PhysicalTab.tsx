import React, { useMemo } from 'react';
import {
  compute18ZoneDensity,
  formatStatNumber,
  type MatchEvent,
  type Player,
  type PlayerMatchStats,
} from '@raktech/shared';
import { Pitch18ZonesHeatmap } from '../../components/pitch/Pitch18ZonesHeatmap';

interface PhysicalTabProps {
  events: MatchEvent[];
  players: Player[];
  playerStats: PlayerMatchStats[];
}

export function PhysicalTab({ events, players, playerStats }: PhysicalTabProps) {
  const zones = useMemo(() => compute18ZoneDensity(events), [events]);
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const sortedStats = useMemo(
    () => [...playerStats].sort((a, b) => b.estimatedDistanceKm - a.estimatedDistanceKm),
    [playerStats],
  );

  const totalTeamKm = useMemo(
    () => sortedStats.reduce((a, s) => a + s.estimatedDistanceKm, 0),
    [sortedStats],
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* 18 Zones Pitch Activity Map */}
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              18 Zones Pitch Activity Distribution
            </h3>
            <span className="text-xs text-[var(--color-text-muted)]">
              Team Est. Distance: <strong>{formatStatNumber(totalTeamKm, 1)} km</strong>
            </span>
          </div>
          <Pitch18ZonesHeatmap zones={zones} />
        </div>

        {/* Estimated Distance Table */}
        <div className="rounded-xl border border-border bg-surface p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
            Estimated Distance Covered (km)
          </h3>
          <div className="space-y-2.5">
            {sortedStats.map((st) => {
              const p = playerMap.get(st.playerId);
              const pct = Math.min(100, (st.estimatedDistanceKm / 12.5) * 100);
              return (
                <div key={st.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--color-text)]">
                      #{p?.shirtNumber ?? '?'} {(p?.fullName ?? 'Player').replace(' (Demo)', '')}
                    </span>
                    <span className="font-mono font-semibold text-[var(--color-text)]">
                      {formatStatNumber(st.estimatedDistanceKm, 1)} km
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-accent transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
