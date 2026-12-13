import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { FileDown } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeBoardroomAnalytics,
  computeSeasonTimeline,
  formatStatNumber,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { exportBrandedPdfReport } from '../../lib/pdfExport';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

export function BoardroomPage() {
  const { accessToken, club } = useAuth();
  const { t, i18n } = useTranslation();

  const seasonQuery = useQuery({
    queryKey: ['boardroom-season', club?.id],
    queryFn: () => apiClient.getSeasonData(accessToken!, club?.id),
    enabled: Boolean(accessToken && club?.id),
  });

  const board = useMemo(() => {
    if (!seasonQuery.data) return null;
    const timeline = computeSeasonTimeline(seasonQuery.data.matches, seasonQuery.data.events);
    return computeBoardroomAnalytics(timeline, seasonQuery.data.players, seasonQuery.data.stats);
  }, [seasonQuery.data]);

  if (seasonQuery.isLoading) return <LoadingState />;
  if (seasonQuery.error) return <ErrorState onRetry={() => void seasonQuery.refetch()} />;
  if (!board || board.matchesCount === 0) return <EmptyState />;

  const handleExportPdf = () => {
    exportBrandedPdfReport({
      reportTitle: 'Executive Boardroom Report',
      subtitle: `Read-only summary · ${board.matchesCount} published matches`,
      club,
      locale: i18n.language === 'ar' ? 'ar' : 'en',
      kpis: [
        { label: 'Record (W-D-L)', value: `${board.wins}-${board.draws}-${board.losses}` },
        { label: 'Performance Stability', value: `${formatStatNumber(board.stabilityScore)} / 100` },
        { label: 'Actual Goals vs xG', value: `${formatStatNumber(board.actualGoalsFor)} vs ${formatStatNumber(board.expectedGoalsFor, 2)}` },
        { label: 'Goals - xG Differential', value: formatStatNumber(board.goalsVsXgDiff, 2) },
        { label: 'Avg Pass Accuracy', value: `${formatStatNumber(board.avgPassAccuracyPct, 1)}%` },
        { label: 'Matches Analysed', value: formatStatNumber(board.matchesCount) },
      ],
      sections: [
        {
          title: 'Squad Efficiency',
          columns: ['Player', 'Pos', 'Mins', 'Goals', 'xG', 'Pass Acc %', 'Duels %'],
          rows: board.squadEfficiency.slice(0, 11).map((p) => [
            p.fullName.replace(' (Demo)', ''),
            p.position ?? '—',
            formatStatNumber(p.minutesPlayed),
            formatStatNumber(p.goals),
            formatStatNumber(p.xg, 2),
            `${formatStatNumber(p.passAccuracyPct, 1)}%`,
            `${formatStatNumber(p.duelSuccessPct, 1)}%`,
          ]),
        },
      ],
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">{t('nav.boardroom')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            {t('shell.readOnlyNotice')} · Performance stability, actual vs expected, and squad
            efficiency.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportPdf}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
        >
          <FileDown className="h-4 w-4" />
          <span>Export Executive PDF</span>
        </button>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="text-xs text-[var(--color-text-muted)]">Performance Stability Index</div>
          <div className="mt-2 text-3xl font-bold text-accent">
            {formatStatNumber(board.stabilityScore)}
            <span className="text-sm font-normal text-[var(--color-text-muted)]"> / 100</span>
          </div>
          <div className="mt-1 text-xs text-[var(--color-text-muted)]">
            Avg Pass Acc: {formatStatNumber(board.avgPassAccuracyPct, 1)}%
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="text-xs text-[var(--color-text-muted)]">Actual vs Expected (xG)</div>
          <div className="mt-2 text-3xl font-bold text-[var(--color-text)]">
            {formatStatNumber(board.actualGoalsFor)}{' '}
            <span className="text-base font-normal text-[var(--color-text-muted)]">
              vs {formatStatNumber(board.expectedGoalsFor, 2)} xG
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--color-text-muted)]">
            Differential: {board.goalsVsXgDiff >= 0 ? '+' : ''}
            {formatStatNumber(board.goalsVsXgDiff, 2)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="text-xs text-[var(--color-text-muted)]">Results (W - D - L)</div>
          <div className="mt-2 text-3xl font-bold text-[var(--color-text)]">
            {formatStatNumber(board.wins)} - {formatStatNumber(board.draws)} -{' '}
            {formatStatNumber(board.losses)}
          </div>
          <div className="mt-1 text-xs text-[var(--color-text-muted)]">
            {formatStatNumber(board.matchesCount)} published matches
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="text-xs text-[var(--color-text-muted)]">Active Squad Contributors</div>
          <div className="mt-2 text-3xl font-bold text-[var(--color-text)]">
            {formatStatNumber(board.squadEfficiency.length)}
          </div>
          <div className="mt-1 text-xs text-[var(--color-text-muted)]">
            Read-only executive snapshot
          </div>
        </div>
      </div>

      {/* Actual vs Expected Chart */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          Actual Goals vs Expected Goals (xG) by Match
        </h3>
        <div className="mt-4 h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={board.actualVsExpectedSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="actualGoals" name="Actual Goals" fill="var(--color-accent)" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expectedXg" name="Expected (xG)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Squad Efficiency Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <div className="border-b border-border px-5 py-3.5 text-sm font-semibold text-[var(--color-text)]">
          Squad Efficiency Overview
        </div>
        <table className="w-full text-start text-sm">
          <thead className="border-b border-border bg-surface-muted/50 text-xs text-[var(--color-text-muted)]">
            <tr>
              <th className="px-4 py-3 text-start">Player</th>
              <th className="px-4 py-3 text-start">Pos</th>
              <th className="px-4 py-3 text-end">Mins</th>
              <th className="px-4 py-3 text-end">Goals</th>
              <th className="px-4 py-3 text-end">xG</th>
              <th className="px-4 py-3 text-end">Pass Acc %</th>
              <th className="px-4 py-3 text-end">Duels %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {board.squadEfficiency.map((row) => (
              <tr key={row.playerId}>
                <td className="px-4 py-3 font-medium text-[var(--color-text)]">{row.fullName}</td>
                <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                  {row.position ?? '—'}
                </td>
                <td className="px-4 py-3 text-end font-mono">{formatStatNumber(row.minutesPlayed)}</td>
                <td className="px-4 py-3 text-end font-mono font-semibold">
                  {formatStatNumber(row.goals)}
                </td>
                <td className="px-4 py-3 text-end font-mono">{formatStatNumber(row.xg, 2)}</td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(row.passAccuracyPct, 1)}%
                </td>
                <td className="px-4 py-3 text-end font-mono">
                  {formatStatNumber(row.duelSuccessPct, 1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
