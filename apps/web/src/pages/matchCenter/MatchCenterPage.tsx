import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { formatStatNumber, type MatchEvent } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { OverviewTab } from './OverviewTab';
import { AveragePositionsTab } from './AveragePositionsTab';
import { PassingTab } from './PassingTab';
import { ShootingTab } from './ShootingTab';

type MatchCenterTab = 'overview' | 'positions' | 'passing' | 'shooting';

const TABS: ReadonlyArray<{ key: MatchCenterTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'positions', label: 'Average Positions' },
  { key: 'passing', label: 'Passing' },
  { key: 'shooting', label: 'Shooting' },
];

export function MatchCenterPage() {
  const { accessToken, club } = useAuth();
  const { t } = useTranslation();

  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<MatchCenterTab>('overview');
  const [selectedEvent, setSelectedEvent] = useState<MatchEvent | null>(null);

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

        <select
          value={selectedMatchId}
          onChange={(e) => {
            setSelectedMatchId(e.target.value);
            setSelectedEvent(null);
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

      {/* Event Selection Banner (Phase 4 Video Hook Ready) */}
      {selectedEvent && (
        <div className="flex items-center justify-between rounded-lg border border-accent/40 bg-accent/5 px-4 py-2.5 text-xs">
          <span>
            Selected event: <strong>{selectedEvent.minute}&apos;{String(selectedEvent.second).padStart(2, '0')}&quot;</strong>{' '}
            ({selectedEvent.type} — {selectedEvent.result ?? 'event'}). Video click-to-play attaches in Phase 4.
          </span>
          <button
            type="button"
            onClick={() => setSelectedEvent(null)}
            className="font-semibold text-accent hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Tab Content */}
      {centerQuery.isLoading ? (
        <LoadingState />
      ) : centerQuery.error || !center ? (
        <ErrorState onRetry={() => void centerQuery.refetch()} />
      ) : (
        <motion.div
          key={activeTab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18 }}
        >
          {activeTab === 'overview' && (
            <OverviewTab
              match={center.match}
              events={center.events}
              players={center.players}
              onSelectEvent={setSelectedEvent}
            />
          )}
          {activeTab === 'positions' && (
            <AveragePositionsTab events={center.events} players={center.players} />
          )}
          {activeTab === 'passing' && (
            <PassingTab
              events={center.events}
              players={center.players}
              onSelectEvent={setSelectedEvent}
            />
          )}
          {activeTab === 'shooting' && (
            <ShootingTab
              events={center.events}
              players={center.players}
              onSelectEvent={setSelectedEvent}
            />
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
