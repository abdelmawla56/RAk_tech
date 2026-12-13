import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { FileDown, PlayCircle } from 'lucide-react';
import {
  computePassingAnalytics,
  computeShootingAnalytics,
  formatStatNumber,
  type MatchEvent,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { exportBrandedPdfReport } from '../../lib/pdfExport';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { VideoPlayerDrawer } from '../../components/video/VideoPlayerDrawer';
import { OverviewTab } from './OverviewTab';
import { AveragePositionsTab } from './AveragePositionsTab';
import { PassingTab } from './PassingTab';
import { ShootingTab } from './ShootingTab';
import { SetPiecesTab } from './SetPiecesTab';
import { DefenceTab } from './DefenceTab';
import { DribblesFoulsTab } from './DribblesFoulsTab';
import { PhysicalTab } from './PhysicalTab';
import { TacticalBoardTab } from './TacticalBoardTab';
import { InsightsBanner } from './InsightsBanner';

type MatchCenterTab =
  | 'overview'
  | 'positions'
  | 'passing'
  | 'setPieces'
  | 'shooting'
  | 'defence'
  | 'dribblesFouls'
  | 'physical'
  | 'tacticalBoard';

const TABS: ReadonlyArray<{ key: MatchCenterTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'positions', label: 'Average Positions' },
  { key: 'passing', label: 'Passing' },
  { key: 'setPieces', label: 'Set Pieces' },
  { key: 'shooting', label: 'Shooting' },
  { key: 'defence', label: 'Defence' },
  { key: 'dribblesFouls', label: 'Dribbles & Fouls' },
  { key: 'physical', label: 'Physical (18 Zones)' },
  { key: 'tacticalBoard', label: 'Tactical Board' },
];

export function MatchCenterPage() {
  const { accessToken, club } = useAuth();
  const { t, i18n } = useTranslation();

  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<MatchCenterTab>('overview');
  const [selectedEvent, setSelectedEvent] = useState<MatchEvent | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);

  const handleOpenEventVideo = (ev: MatchEvent) => {
    setSelectedEvent(ev);
    setVideoOpen(true);
  };

  const matchesQuery = useQuery({
    queryKey: ['matches', club?.id],
    queryFn: () => apiClient.listMatches(accessToken!, club?.id),
    enabled: Boolean(accessToken && club?.id),
  });

  const matches = useMemo(() => matchesQuery.data?.matches ?? [], [matchesQuery.data?.matches]);

  useEffect(() => {
    if (!selectedMatchId && matches[0]) {
      setSelectedMatchId(matches[0].id);
    }
  }, [matches, selectedMatchId]);

  const centerQuery = useQuery({
    queryKey: ['match-center', selectedMatchId],
    queryFn: () => apiClient.getMatchCenter(accessToken!, selectedMatchId),
    enabled: Boolean(accessToken && selectedMatchId),
  });

  if (matchesQuery.isLoading) return <LoadingState />;
  if (matchesQuery.error) return <ErrorState onRetry={() => void matchesQuery.refetch()} />;
  if (matches.length === 0) return <EmptyState />;

  const center = centerQuery.data;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Top Bar: Title + Match Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            {t('nav.matchCenter')}
          </h1>
          {center && (
            <p className="mt-0.5 text-sm text-[var(--color-text-muted)]">
              {center.match.competition} · {center.match.round} · {center.match.matchDate}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {center && (
            <button
              type="button"
              onClick={() => {
                const passing = computePassingAnalytics(center.events);
                const shooting = computeShootingAnalytics(center.events);
                exportBrandedPdfReport({
                  reportTitle: `Match Report — vs ${center.match.opponentName}`,
                  subtitle: `${center.match.competition} · ${center.match.round} · ${center.match.matchDate}`,
                  club,
                  locale: i18n.language === 'ar' ? 'ar' : 'en',
                  kpis: [
                    {
                      label: 'Score (HT)',
                      value: `${center.match.fullTimeGoalsFor}-${center.match.fullTimeGoalsAgainst} (${center.match.halfTimeGoalsFor}-${center.match.halfTimeGoalsAgainst})`,
                    },
                    { label: 'xG / xGOT', value: `${formatStatNumber(shooting.totalXg, 2)} / ${formatStatNumber(shooting.totalXgot, 2)}` },
                    { label: 'Pass Accuracy', value: `${formatStatNumber(passing.accuracyPct, 1)}%` },
                    { label: 'Progressive Passes', value: formatStatNumber(passing.progressive) },
                    { label: 'Zone 14 / Box Entries', value: `${passing.zone14} / ${passing.boxEntries}` },
                    { label: 'Shots (On Target)', value: `${shooting.totalShots} (${shooting.onTarget})` },
                  ],
                  sections: [
                    {
                      title: 'Player Match Summary',
                      columns: ['Player', 'Mins', 'Passes', 'Prog', 'Shots', 'xG', 'Dist (km)'],
                      rows: center.playerStats.map((s) => {
                        const pl = center.players.find((p) => p.id === s.playerId);
                        return [
                          (pl?.fullName ?? '—').replace(' (Demo)', ''),
                          formatStatNumber(s.minutesPlayed),
                          `${s.passesCompleted}/${s.passesAttempted}`,
                          formatStatNumber(s.progressivePasses),
                          formatStatNumber(s.shots),
                          formatStatNumber(s.xg, 2),
                          formatStatNumber(s.estimatedDistanceKm, 1),
                        ];
                      }),
                    },
                  ],
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-[var(--color-text)] hover:bg-surface-muted"
            >
              <FileDown className="h-4 w-4" />
              <span>PDF</span>
            </button>
          )}
          {center?.video && (
            <button
              type="button"
              onClick={() => {
                setSelectedEvent(null);
                setVideoOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              <PlayCircle className="h-4 w-4" />
              <span>Watch Match Video</span>
            </button>
          )}
          <select
            value={selectedMatchId}
            onChange={(e) => {
              setSelectedMatchId(e.target.value);
              setSelectedEvent(null);
              setVideoOpen(false);
            }}
            className="rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-[var(--color-text)]"
          >
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                vs {m.opponentName} ({formatStatNumber(m.fullTimeGoalsFor)}-
                {formatStatNumber(m.fullTimeGoalsAgainst)}) · {m.round}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={[
                'rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-150',
                active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-[var(--color-text-muted)] hover:bg-surface-muted hover:text-[var(--color-text)]',
              ].join(' ')}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {centerQuery.isLoading ? (
        <LoadingState />
      ) : centerQuery.error || !center ? (
        <ErrorState onRetry={() => void centerQuery.refetch()} />
      ) : (
        <>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <InsightsBanner matchId={center.match.id} />
                <OverviewTab
                  match={center.match}
                  events={center.events}
                  players={center.players}
                  onSelectEvent={handleOpenEventVideo}
                />
              </div>
            )}
            {activeTab === 'positions' && (
              <AveragePositionsTab events={center.events} players={center.players} />
            )}
            {activeTab === 'passing' && (
              <PassingTab
                events={center.events}
                players={center.players}
                onSelectEvent={handleOpenEventVideo}
              />
            )}
            {activeTab === 'setPieces' && (
              <SetPiecesTab
                events={center.events}
                players={center.players}
                onSelectEvent={handleOpenEventVideo}
              />
            )}
            {activeTab === 'shooting' && (
              <ShootingTab
                events={center.events}
                players={center.players}
                onSelectEvent={handleOpenEventVideo}
              />
            )}
            {activeTab === 'defence' && (
              <DefenceTab
                events={center.events}
                players={center.players}
                onSelectEvent={handleOpenEventVideo}
              />
            )}
            {activeTab === 'dribblesFouls' && (
              <DribblesFoulsTab
                events={center.events}
                players={center.players}
                onSelectEvent={handleOpenEventVideo}
              />
            )}
            {activeTab === 'physical' && (
              <PhysicalTab
                events={center.events}
                players={center.players}
                playerStats={center.playerStats}
              />
            )}
            {activeTab === 'tacticalBoard' && <TacticalBoardTab matchId={center.match.id} />}
          </motion.div>

          <VideoPlayerDrawer
            open={videoOpen}
            onClose={() => setVideoOpen(false)}
            match={center.match}
            video={center.video}
            event={selectedEvent}
            players={center.players}
          />
        </>
      )}
    </motion.div>
  );
}
