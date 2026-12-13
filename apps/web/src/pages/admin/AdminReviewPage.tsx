import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Send, Sparkles, XCircle } from 'lucide-react';
import { formatStatNumber } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiError } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

export function AdminReviewPage() {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const clubsQuery = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken),
  });

  const matchesQuery = useQuery({
    queryKey: ['admin-matches'],
    queryFn: () => apiClient.listAdminMatches(accessToken!),
    enabled: Boolean(accessToken),
  });

  const reportQuery = useQuery({
    queryKey: ['admin-match-validation', selectedMatchId],
    queryFn: () => apiClient.getMatchValidationReport(accessToken!, selectedMatchId!),
    enabled: Boolean(accessToken && selectedMatchId),
  });

  const insightsQuery = useQuery({
    queryKey: ['admin-match-insights', selectedMatchId],
    queryFn: () => apiClient.listAiInsights(accessToken!, selectedMatchId!),
    enabled: Boolean(accessToken && selectedMatchId),
  });

  const generateInsightsMutation = useMutation({
    mutationFn: (matchId: string) => apiClient.generateAiInsights(accessToken!, matchId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-match-insights', selectedMatchId] });
    },
  });

  const approveInsightMutation = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      apiClient.approveAiInsight(accessToken!, id, approved),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-match-insights', selectedMatchId] });
    },
  });

  const publishMutation = useMutation({
    mutationFn: (matchId: string) => apiClient.publishMatch(accessToken!, matchId),
    onSuccess: () => {
      setPublishError(null);
      void qc.invalidateQueries({ queryKey: ['admin-matches'] });
    },
    onError: (err) => {
      setPublishError(err instanceof ApiError ? err.code : 'PUBLISH_FAILED');
    },
  });

  if (clubsQuery.isLoading || matchesQuery.isLoading) return <LoadingState />;
  if (clubsQuery.error || matchesQuery.error) {
    return <ErrorState onRetry={() => void matchesQuery.refetch()} />;
  }

  const clubMap = new Map((clubsQuery.data?.clubs ?? []).map((c) => [c.id, c]));
  const matches = matchesQuery.data?.matches ?? [];
  const selectedMatch = matches.find((m) => m.id === selectedMatchId) ?? null;
  const report = reportQuery.data?.report ?? null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text)]">
          {t('admin.reviewTitle')}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('admin.reviewSubtitle')}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Match List */}
        <div className="space-y-2.5 lg:col-span-5">
          {matches.length === 0 ? (
            <EmptyState />
          ) : (
            matches.map((m) => {
              const club = clubMap.get(m.clubId);
              const active = selectedMatchId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMatchId(m.id);
                    setPublishError(null);
                  }}
                  className={[
                    'w-full rounded-xl border p-4 text-start transition-colors',
                    active
                      ? 'border-accent bg-accent/5'
                      : 'border-border bg-surface hover:border-accent/50',
                  ].join(' ')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--color-text-muted)]">
                      {club?.config.clubName.en ?? m.clubId} · {m.round}
                    </span>
                    <span
                      className={[
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        m.status === 'published'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
                      ].join(' ')}
                    >
                      {m.status === 'published' ? t('admin.published') : t('admin.draft')}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-semibold text-[var(--color-text)]">
                      vs {m.opponentName}
                    </span>
                    <span className="text-sm font-bold text-accent">
                      {formatStatNumber(m.fullTimeGoalsFor)} -{' '}
                      {formatStatNumber(m.fullTimeGoalsAgainst)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                    {m.competition} · {m.matchDate}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Validation Report Panel */}
        <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-7">
          {!selectedMatch ? (
            <EmptyState
              title="Select a match to inspect"
              description="Review attack direction per half, section totals, impossible values, and unmatched players before publishing."
            />
          ) : reportQuery.isLoading ? (
            <LoadingState />
          ) : !report ? (
            <ErrorState onRetry={() => void reportQuery.refetch()} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[var(--color-text)]">
                    Validation Report — vs {selectedMatch.opponentName}
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {selectedMatch.competition} · {selectedMatch.round} · {selectedMatch.matchDate}
                  </p>
                </div>

                {selectedMatch.status === 'draft' && (
                  <button
                    type="button"
                    disabled={!report.canPublish || publishMutation.isPending}
                    onClick={() => publishMutation.mutate(selectedMatch.id)}
                    className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>{t('admin.publishMatch')}</span>
                  </button>
                )}
              </div>

              {publishError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {publishError}
                </div>
              )}

              {/* Checklist Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
                  <div className="text-xs text-[var(--color-text-muted)]">
                    Attack Direction (1H / 2H)
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                    {report.attackDirection.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500" />
                    )}
                    <span>
                      {report.attackDirection.firstHalf ?? '—'} /{' '}
                      {report.attackDirection.secondHalf ?? '—'}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-surface-muted/40 p-3.5">
                  <div className="text-xs text-[var(--color-text-muted)]">
                    Cross-Section Totals
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                    {report.totals.totalsMatch ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                    )}
                    <span>
                      Events: {formatStatNumber(report.totals.totalEvents)} · Matched:{' '}
                      {formatStatNumber(report.totals.matchedEvents)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Errors */}
              {report.errors.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-red-600">
                    Blocking Errors ({report.errors.length})
                  </h3>
                  {report.errors.map((err, idx) => (
                    <div
                      key={`${err.code}-${idx}`}
                      className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                    >
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{err.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Warnings */}
              {report.warnings.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                    Warnings ({report.warnings.length})
                  </h3>
                  {report.warnings.map((w, idx) => (
                    <div
                      key={`${w.code}-${idx}`}
                      className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {report.errors.length === 0 && report.warnings.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>All pre-publish validation checks passed. Ready to publish.</span>
                </div>
              )}

              {/* AI Insights Generation & Admin Approval */}
              <div className="space-y-3 border-t border-border pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-text)]">
                    <Sparkles className="h-4 w-4 text-accent" />
                    <span>AI Insights (Admin Approval Required)</span>
                  </div>
                  <button
                    type="button"
                    disabled={generateInsightsMutation.isPending}
                    onClick={() => generateInsightsMutation.mutate(selectedMatch.id)}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-muted"
                  >
                    Generate from Calculated Stats
                  </button>
                </div>

                {(insightsQuery.data?.insights ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--color-text-muted)]">
                    No AI insights generated yet for this match.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {(insightsQuery.data?.insights ?? []).map((ins) => (
                      <div
                        key={ins.id}
                        className="rounded-lg border border-border bg-surface-muted/40 p-3.5 text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--color-text)]">
                            {ins.category}
                          </span>
                          <button
                            type="button"
                            disabled={approveInsightMutation.isPending}
                            onClick={() =>
                              approveInsightMutation.mutate({
                                id: ins.id,
                                approved: !ins.approved,
                              })
                            }
                            className={[
                              'rounded-md px-2.5 py-1 text-[11px] font-semibold',
                              ins.approved
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-accent text-accent-foreground hover:bg-accent-hover',
                            ].join(' ')}
                          >
                            {ins.approved ? 'Approved (Visible to Club)' : 'Approve for Club'}
                          </button>
                        </div>
                        <p className="text-[var(--color-text-muted)]">{ins.contentEn}</p>
                        <p dir="rtl" className="text-[var(--color-text-muted)]">
                          {ins.contentAr}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
