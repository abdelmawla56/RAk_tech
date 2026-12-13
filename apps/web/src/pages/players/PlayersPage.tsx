import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import {
  computePlayerProfileSummary,
  formatStatNumber,
  type PlayerProfileSummary,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { PlayerSidePanel } from './PlayerSidePanel';

export function PlayersPage() {
  const { accessToken, club } = useAuth();
  const { t } = useTranslation();

  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState('ALL');
  const [selectedProfile, setSelectedProfile] = useState<PlayerProfileSummary | null>(null);

  const playersQuery = useQuery({
    queryKey: ['players', club?.id],
    queryFn: () => apiClient.listPlayers(accessToken!, club?.id),
    enabled: Boolean(accessToken && club?.id),
  });

  const profiles = useMemo(() => {
    const data = playersQuery.data;
    if (!data) return [];
    return data.players.map((player) =>
      computePlayerProfileSummary(
        player,
        data.events.filter((e) => e.playerId === player.id),
        data.stats.filter((s) => s.playerId === player.id),
      ),
    );
  }, [playersQuery.data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (posFilter !== 'ALL' && (p.player.position ?? '').toUpperCase() !== posFilter) {
        return false;
      }
      if (q && !p.player.fullName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [profiles, query, posFilter]);

  if (playersQuery.isLoading) return <LoadingState />;
  if (playersQuery.error) return <ErrorState onRetry={() => void playersQuery.refetch()} />;
  if (profiles.length === 0) return <EmptyState />;

  const positions = ['ALL', ...Array.from(new Set(profiles.map((p) => p.player.position ?? 'CM')))];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">{t('nav.players')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Click any player for the quick side panel, or open their full profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-[var(--color-text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search squad..."
              className="rounded-lg border border-border bg-surface py-2 pe-3 ps-9 text-sm"
            />
          </div>
          <select
            value={posFilter}
            onChange={(e) => setPosFilter(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            {positions.map((pos) => (
              <option key={pos} value={pos}>
                {pos}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Squad Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-border bg-surface-muted/50 text-xs text-[var(--color-text-muted)]">
            <tr>
              <th className="px-4 py-3 text-start">Player</th>
              <th className="px-4 py-3 text-start">Pos</th>
              <th className="px-4 py-3 text-end">Mins</th>
              <th className="px-4 py-3 text-end">Pass Acc</th>
              <th className="px-4 py-3 text-end">Prog / 90</th>
              <th className="px-4 py-3 text-end">xG / 90</th>
              <th className="px-4 py-3 text-end">Duels %</th>
              <th className="px-4 py-3 text-end">Dist (km)</th>
              <th className="px-4 py-3 text-end">Profile</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((p) => (
              <tr
                key={p.player.id}
                onClick={() => setSelectedProfile(p)}
                className="cursor-pointer transition-colors hover:bg-surface-muted/40"
              >
                <td className="px-4 py-3 font-medium text-[var(--color-text)]">
                  #{p.player.shirtNumber ?? '?'} {p.player.fullName}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                  {p.player.position ?? '—'}
                </td>
                <td className="px-4 py-3 text-end font-mono">{formatStatNumber(p.minutesPlayed)}</td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(p.passAccuracyPct, 1)}%
                </td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(p.progressivePassesPer90, 1)}
                </td>
                <td className="px-4 py-3 text-end font-mono">{formatStatNumber(p.xgPer90, 2)}</td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(p.duelSuccessPct, 1)}%
                </td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(p.estimatedDistanceKm, 1)}
                </td>
                <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                  <Link
                    to={`/players/${p.player.id}`}
                    className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/10"
                  >
                    Full Page
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PlayerSidePanel profile={selectedProfile} onClose={() => setSelectedProfile(null)} />
    </motion.div>
  );
}
