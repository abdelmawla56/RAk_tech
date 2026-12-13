import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import { computePlayerProfileSummary, formatStatNumber } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { ErrorState, LoadingState } from '../../components/States';
import { Pitch18ZonesHeatmap } from '../../components/pitch/Pitch18ZonesHeatmap';
import { PassingTab } from '../matchCenter/PassingTab';
import { SetPiecesTab } from '../matchCenter/SetPiecesTab';
import { ShootingTab } from '../matchCenter/ShootingTab';
import { DefenceTab } from '../matchCenter/DefenceTab';
import { DribblesFoulsTab } from '../matchCenter/DribblesFoulsTab';
import { PhysicalTab } from '../matchCenter/PhysicalTab';

type PlayerTab =
  | 'overview'
  | 'passing'
  | 'setPieces'
  | 'shooting'
  | 'defence'
  | 'dribblesFouls'
  | 'physical';

const PLAYER_TABS: ReadonlyArray<{ key: PlayerTab; label: string }> = [
  { key: 'overview', label: 'Overview & Radar' },
  { key: 'passing', label: 'Passing' },
  { key: 'setPieces', label: 'Set Pieces' },
  { key: 'shooting', label: 'Shooting' },
  { key: 'defence', label: 'Defence' },
  { key: 'dribblesFouls', label: 'Dribbles & Fouls' },
  { key: 'physical', label: 'Physical (18 Zones)' },
];

export function PlayerProfilePage() {
  const { playerId } = useParams<{ playerId: string }>();
  const { accessToken } = useAuth();
  const [activeTab, setActiveTab] = useState<PlayerTab>('overview');

  const profileQuery = useQuery({
    queryKey: ['player-profile', playerId],
    queryFn: () => apiClient.getPlayerProfile(accessToken!, playerId!),
    enabled: Boolean(accessToken && playerId),
  });

  const summary = useMemo(() => {
    const d = profileQuery.data;
    if (!d) return null;
    return computePlayerProfileSummary(d.player, d.events, d.stats);
  }, [profileQuery.data]);

  if (profileQuery.isLoading) return <LoadingState />;
  if (profileQuery.error || !profileQuery.data || !summary) {
    return <ErrorState onRetry={() => void profileQuery.refetch()} />;
  }

  const { player, players, events, stats } = profileQuery.data;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Breadcrumb & Header */}
      <div className="space-y-2">
        <Link
          to="/players"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          <span>Back to Squad</span>
        </Link>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            #{player.shirtNumber ?? '?'} {player.fullName}
          </h1>
          <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-[var(--color-text-muted)]">
            {player.position ?? 'Player'} · {formatStatNumber(summary.minutesPlayed)} mins
          </span>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {PLAYER_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={[
              'rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors',
              activeTab === t.key
                ? 'bg-accent text-accent-foreground'
                : 'text-[var(--color-text-muted)] hover:bg-surface-muted hover:text-[var(--color-text)]',
            ].join(' ')}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Goals', value: formatStatNumber(summary.goals) },
              { label: 'xG Per 90', value: formatStatNumber(summary.xgPer90, 2) },
              { label: 'Pass Accuracy', value: `${formatStatNumber(summary.passAccuracyPct, 1)}%` },
              { label: 'Prog Passes / 90', value: formatStatNumber(summary.progressivePassesPer90, 1) },
              { label: 'Duels Won %', value: `${formatStatNumber(summary.duelSuccessPct, 1)}%` },
              { label: 'Dist Per 90', value: `${formatStatNumber(summary.distancePer90Km, 1)} km` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
                <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
                <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-5">
              <h3 className="text-sm font-semibold text-[var(--color-text)]">
                Player Performance Radar
              </h3>
              <div className="mt-3 h-72 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={summary.radar}>
                    <PolarGrid stroke="var(--color-border)" />
                    <PolarAngleAxis
                      dataKey="metric"
                      tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
                    />
                    <Radar
                      dataKey="value"
                      stroke="var(--color-accent)"
                      fill="var(--color-accent)"
                      fillOpacity={0.32}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5 lg:col-span-7">
              <h3 className="mb-3 text-sm font-semibold text-[var(--color-text)]">
                Player Activity Heatmap (18 Zones)
              </h3>
              <Pitch18ZonesHeatmap zones={summary.heatmap18} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'passing' && <PassingTab events={events} players={players} />}
      {activeTab === 'setPieces' && <SetPiecesTab events={events} players={players} />}
      {activeTab === 'shooting' && <ShootingTab events={events} players={players} />}
      {activeTab === 'defence' && <DefenceTab events={events} players={players} />}
      {activeTab === 'dribblesFouls' && <DribblesFoulsTab events={events} players={players} />}
      {activeTab === 'physical' && (
        <PhysicalTab events={events} players={players} playerStats={stats} />
      )}
    </motion.div>
  );
}
