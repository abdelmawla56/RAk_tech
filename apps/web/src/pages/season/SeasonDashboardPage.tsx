import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { FileDown } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeSeasonTimeline,
  filterSeasonMatches,
  formatStatNumber,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { exportBrandedPdfReport } from '../../lib/pdfExport';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

export function SeasonDashboardPage() {
  const { accessToken, club } = useAuth();
  const { t, i18n } = useTranslation();

  const [season, setSeason] = useState<string>('ALL');
  const [lastN, setLastN] = useState<number>(0);
  const [roundMin, setRoundMin] = useState<string>('');
  const [roundMax, setRoundMax] = useState<string>('');
  const [chosenMatchIds, setChosenMatchIds] = useState<string[]>([]);

  const seasonQuery = useQuery({
    queryKey: ['season-data', club?.id],
    queryFn: () => apiClient.getSeasonData(accessToken!, club?.id),
    enabled: Boolean(accessToken && club?.id),
  });

  const allPoints = useMemo(() => {
    if (!seasonQuery.data) return [];
    return computeSeasonTimeline(seasonQuery.data.matches, seasonQuery.data.events);
  }, [seasonQuery.data]);

  const filteredPoints = useMemo(
    () =>
      filterSeasonMatches(allPoints, {
        season,
        lastN: lastN > 0 ? lastN : null,
        roundMin: roundMin !== '' ? Number(roundMin) : null,
        roundMax: roundMax !== '' ? Number(roundMax) : null,
        chosenMatchIds,
      }),
    [allPoints, season, lastN, roundMin, roundMax, chosenMatchIds],
  );

  const seasons = useMemo(
    () => ['ALL', ...Array.from(new Set(allPoints.map((p) => p.season)))],
    [allPoints],
  );

  const toggleChosenMatch = (id: string) => {
    setChosenMatchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  if (seasonQuery.isLoading) return <LoadingState />;
  if (seasonQuery.error) return <ErrorState onRetry={() => void seasonQuery.refetch()} />;
  if (allPoints.length === 0) return <EmptyState />;

  const avgPassAcc =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.passAccuracyPct, 0) / filteredPoints.length
      : 0;
  const avgProg =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.progressivePasses, 0) / filteredPoints.length
      : 0;
  const avgFinalThird =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.finalThirdEntries, 0) / filteredPoints.length
      : 0;
  const avgXg =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.xg, 0) / filteredPoints.length
      : 0;
  const avgHighRec =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.highRecoveries, 0) / filteredPoints.length
      : 0;
  const avgPress =
    filteredPoints.length > 0
      ? filteredPoints.reduce((a, p) => a + p.pressing, 0) / filteredPoints.length
      : 0;

  const handleExportPdf = () => {
    exportBrandedPdfReport({
      reportTitle: 'Season Performance Trends Report',
      subtitle: `Matches included: ${filteredPoints.length} · Season: ${season}`,
      club,
      locale: i18n.language === 'ar' ? 'ar' : 'en',
      kpis: [
        { label: 'Avg Pass Accuracy', value: `${formatStatNumber(avgPassAcc, 1)}%` },
        { label: 'Avg Progressive Passes', value: formatStatNumber(avgProg, 1) },
        { label: 'Avg Final Third Entries', value: formatStatNumber(avgFinalThird, 1) },
        { label: 'Avg xG', value: formatStatNumber(avgXg, 2) },
        { label: 'Avg High Recoveries', value: formatStatNumber(avgHighRec, 1) },
        { label: 'Avg Pressing Actions', value: formatStatNumber(avgPress, 1) },
      ],
      sections: [
        {
          title: 'Match-by-Match Timeline',
          columns: [
            'Round',
            'Opponent',
            'Score',
            'Pass Acc %',
            'Prog Passes',
            'Final 3rd',
            'xG',
            'High Rec',
          ],
          rows: filteredPoints.map((p) => [
            p.round,
            p.opponentName.replace(' (Demo)', ''),
            `${p.goalsFor}-${p.goalsAgainst}`,
            `${formatStatNumber(p.passAccuracyPct, 1)}%`,
            formatStatNumber(p.progressivePasses),
            formatStatNumber(p.finalThirdEntries),
            formatStatNumber(p.xg, 2),
            formatStatNumber(p.highRecoveries),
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
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">{t('nav.season')}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">
            Filter by season, last N matches, round range, or chosen matches.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportPdf}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
        >
          <FileDown className="h-4 w-4" />
          <span>Export Branded PDF</span>
        </button>
      </div>

      {/* Filters Bar (instant client-side < 500ms) */}
      <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium"
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                Season: {s}
              </option>
            ))}
          </select>

          <select
            value={lastN}
            onChange={(e) => setLastN(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium"
          >
            <option value={0}>All Matches</option>
            <option value={2}>Last 2 Matches</option>
            <option value={3}>Last 3 Matches</option>
            <option value={5}>Last 5 Matches</option>
          </select>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--color-text-muted)]">Rounds:</span>
            <input
              type="number"
              min={1}
              placeholder="From"
              value={roundMin}
              onChange={(e) => setRoundMin(e.target.value)}
              className="w-20 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
            />
            <span>–</span>
            <input
              type="number"
              min={1}
              placeholder="To"
              value={roundMax}
              onChange={(e) => setRoundMax(e.target.value)}
              className="w-20 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
            />
          </div>

          {chosenMatchIds.length > 0 && (
            <button
              type="button"
              onClick={() => setChosenMatchIds([])}
              className="text-xs font-semibold text-accent hover:underline"
            >
              Clear chosen ({chosenMatchIds.length})
            </button>
          )}
        </div>

        {/* Chosen Matches multi-select pills */}
        <div className="flex flex-wrap gap-1.5">
          {allPoints.map((p) => {
            const selected = chosenMatchIds.includes(p.matchId);
            return (
              <button
                key={p.matchId}
                type="button"
                onClick={() => toggleChosenMatch(p.matchId)}
                className={[
                  'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  selected
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-surface-muted/40 text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                ].join(' ')}
              >
                {p.round} vs {p.opponentName.replace(' (Demo)', '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Averages */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Pass Accuracy', value: `${formatStatNumber(avgPassAcc, 1)}%` },
          { label: 'Progressive Passes', value: formatStatNumber(avgProg, 1) },
          { label: 'Final 3rd Entries', value: formatStatNumber(avgFinalThird, 1) },
          { label: 'xG / Match', value: formatStatNumber(avgXg, 2) },
          { label: 'High Recoveries', value: formatStatNumber(avgHighRec, 1) },
          { label: 'Pressing', value: formatStatNumber(avgPress, 1) },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-border bg-surface p-4">
            <div className="text-xs text-[var(--color-text-muted)]">{k.label}</div>
            <div className="mt-1 text-xl font-bold text-[var(--color-text)]">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Trend Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            Passing & Progression Trend
          </h3>
          <div className="mt-4 h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="round" tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="passAccuracyPct"
                  name="Pass Acc %"
                  stroke="var(--color-accent)"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="progressivePasses"
                  name="Progressive Passes"
                  stroke="#38BDF8"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="finalThirdEntries"
                  name="Final 3rd Entries"
                  stroke="#F59E0B"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            xG, High Recoveries & Pressing Trend
          </h3>
          <div className="mt-4 h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={filteredPoints}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="round" tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="xg" name="xG" stroke="#10B981" strokeWidth={2.5} />
                <Line
                  type="monotone"
                  dataKey="highRecoveries"
                  name="High Recoveries"
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="pressing"
                  name="Pressing"
                  stroke="#A855F7"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
