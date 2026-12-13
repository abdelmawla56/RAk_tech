import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { formatStatNumber } from '@raktech/shared';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../components/States';

interface WorkspaceSectionPageProps {
  titleKey: string;
  sectionKind: 'admin' | 'club' | 'boardroom';
}

export function WorkspaceSectionPage({ titleKey, sectionKind }: WorkspaceSectionPageProps) {
  const { user, club, accessToken, mode } = useAuth();
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';

  const clubsQuery = useQuery({
    queryKey: ['clubs', user?.id],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken && sectionKind === 'admin'),
  });

  const matchesQuery = useQuery({
    queryKey: ['matches', club?.id],
    queryFn: () => apiClient.listMatches(accessToken!, club?.id),
    enabled: Boolean(accessToken && club?.id && sectionKind !== 'admin'),
  });

  const isLoading = sectionKind === 'admin' ? clubsQuery.isLoading : matchesQuery.isLoading;
  const error = sectionKind === 'admin' ? clubsQuery.error : matchesQuery.error;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
            {t(titleKey)}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            {t('shell.welcomeBack')}, {user?.fullName}
          </p>
        </div>

        {sectionKind === 'boardroom' && (
          <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-[var(--color-text-muted)]">
            {t('shell.readOnlyNotice')}
          </span>
        )}
        {sectionKind === 'admin' && (
          <span className="rounded-full border border-teal-300 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
            {t('shell.adminBrandingNotice')}
          </span>
        )}
      </div>

      {/* Live Tenant-Scoped Data Verification Card */}
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState
          message={error instanceof Error ? error.message : undefined}
          onRetry={() => {
            if (sectionKind === 'admin') void clubsQuery.refetch();
            else void matchesQuery.refetch();
          }}
        />
      ) : sectionKind === 'admin' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {(clubsQuery.data?.clubs ?? []).map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-xl border border-border bg-surface p-5 shadow-xs"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={c.config.logoUrl}
                  alt={c.name}
                  className="h-10 w-10 rounded-lg object-contain"
                />
                <div>
                  <div className="font-semibold text-[var(--color-text)]">
                    {isArabic ? c.config.clubName.ar : c.config.clubName.en}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)]">
                    /{c.slug} · max_users: {formatStatNumber(c.maxUsers)}
                  </div>
                </div>
              </div>
              <span
                className="h-4 w-4 rounded-full border border-border"
                style={{ backgroundColor: c.config.theme.accentColor }}
                title={c.config.theme.accentColor}
              />
            </div>
          ))}
        </div>
      ) : (matchesQuery.data?.matches.length ?? 0) === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(matchesQuery.data?.matches ?? []).map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-accent/60"
            >
              <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                <span>
                  {m.competition} · {m.round}
                </span>
                <span>{m.matchDate}</span>
              </div>
              <div className="mt-3 flex items-baseline justify-between">
                <span className="font-semibold text-[var(--color-text)]">
                  vs {m.opponentName}
                </span>
                <span className="rounded-md bg-accent/10 px-2.5 py-0.5 text-sm font-bold text-accent">
                  {formatStatNumber(m.fullTimeGoalsFor)} - {formatStatNumber(m.fullTimeGoalsAgainst)}
                </span>
              </div>
              <div className="mt-2 text-xs text-[var(--color-text-muted)]">
                HT: {formatStatNumber(m.halfTimeGoalsFor)} - {formatStatNumber(m.halfTimeGoalsAgainst)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Phase 1 Status Footer Card */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[var(--color-text)]">
            {t('shell.phaseReady')}
          </div>
          {mode === 'mock' && (
            <span className="text-xs text-[var(--color-text-muted)]">{t('app.demoDataNote')}</span>
          )}
        </div>
        <p className="mt-1.5 text-xs text-[var(--color-text-muted)]">{t('shell.termsPreview')}</p>
      </div>
    </motion.div>
  );
}
