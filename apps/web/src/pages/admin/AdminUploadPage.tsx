import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, FileSpreadsheet, FlaskConical, Upload } from 'lucide-react';
import {
  CSV_MAPPING_STATUS,
  DEMO_EVENTS_CSV,
  DEMO_METADATA_CSV,
  type Match,
  type ValidationReport,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiError } from '../../lib/apiClient';
import { ErrorState, LoadingState } from '../../components/States';

export function AdminUploadPage() {
  const { accessToken, mode } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [clubId, setClubId] = useState('');
  const [matchDate, setMatchDate] = useState('');
  const [season, setSeason] = useState('2025/26');
  const [competition, setCompetition] = useState('');
  const [round, setRound] = useState('');
  const [opponentName, setOpponentName] = useState('');
  const [isHome, setIsHome] = useState(true);
  const [ftFor, setFtFor] = useState('');
  const [ftAgainst, setFtAgainst] = useState('');
  const [htFor, setHtFor] = useState('');
  const [htAgainst, setHtAgainst] = useState('');
  const [driveFileId, setDriveFileId] = useState('');
  const [firstHalfOffsetSec, setFirstHalfOffsetSec] = useState('15');
  const [secondHalfOffsetSec, setSecondHalfOffsetSec] = useState('2800');

  const [eventsCsvText, setEventsCsvText] = useState('');
  const [eventsFileName, setEventsFileName] = useState('');
  const [metadataCsvText, setMetadataCsvText] = useState('');
  const [metadataFileName, setMetadataFileName] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<{ match: Match; report: ValidationReport } | null>(null);

  const clubsQuery = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken),
  });

  const clubs = clubsQuery.data?.clubs ?? [];

  const handleLoadDemoFixture = () => {
    const defaultClub = clubs[0];
    if (defaultClub) setClubId(defaultClub.id);
    setMatchDate('2026-01-20');
    setSeason('2025/26');
    setCompetition('Egyptian Premier League');
    setRound('Round 16');
    setOpponentName('Smouha SC (Demo)');
    setIsHome(true);
    setFtFor('2');
    setFtAgainst('0');
    setHtFor('1');
    setHtAgainst('0');
    setDriveFileId('mock-video-club-a-r16.mp4');
    setFirstHalfOffsetSec('15');
    setSecondHalfOffsetSec('2800');
    setEventsCsvText(DEMO_EVENTS_CSV);
    setEventsFileName('demo_events.csv');
    setMetadataCsvText(DEMO_METADATA_CSV);
    setMetadataFileName('demo_metadata.csv');
    setFormError(null);
    setResult(null);
  };

  const readFileInput = (file: File | undefined, target: 'events' | 'metadata') => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      if (target === 'events') {
        setEventsCsvText(text);
        setEventsFileName(file.name);
      } else {
        setMetadataCsvText(text);
        setMetadataFileName(file.name);
      }
    };
    reader.readAsText(file);
  };

  const ingestMutation = useMutation({
    mutationFn: async () => {
      // Required fields check (block saving if empty)
      if (
        !clubId ||
        !matchDate.trim() ||
        !competition.trim() ||
        !round.trim() ||
        !opponentName.trim() ||
        ftFor === '' ||
        ftAgainst === '' ||
        htFor === '' ||
        htAgainst === '' ||
        !driveFileId.trim() ||
        !eventsCsvText.trim() ||
        !metadataCsvText.trim()
      ) {
        throw new Error(
          'All required fields (club, date, competition, round, opponent, FT/HT scores, Drive video ID, events.csv, and metadata.csv) must be completed.',
        );
      }

      const draftKey = `draft-${Date.now()}`;
      // 1. Get signed upload URLs and upload straight to storage (bypasses Vercel 4.5 MB API cap)
      const [signedEvents, signedMeta] = await Promise.all([
        apiClient.createSignedUploadUrl(accessToken!, {
          clubId,
          matchId: draftKey,
          fileName: eventsFileName || 'events.csv',
          contentType: 'text/csv',
        }),
        apiClient.createSignedUploadUrl(accessToken!, {
          clubId,
          matchId: draftKey,
          fileName: metadataFileName || 'metadata.csv',
          contentType: 'text/csv',
        }),
      ]);

      await Promise.all([
        apiClient.uploadTextToSignedUrl(signedEvents.uploadUrl, eventsCsvText, 'text/csv'),
        apiClient.uploadTextToSignedUrl(signedMeta.uploadUrl, metadataCsvText, 'text/csv'),
      ]);

      // 2. Trigger API ingestion + validation
      return apiClient.ingestMatch(accessToken!, {
        clubId,
        matchDate: matchDate.trim(),
        season: season.trim() || '2025/26',
        competition: competition.trim(),
        round: round.trim(),
        opponentName: opponentName.trim(),
        isHome,
        fullTimeGoalsFor: Number(ftFor),
        fullTimeGoalsAgainst: Number(ftAgainst),
        halfTimeGoalsFor: Number(htFor),
        halfTimeGoalsAgainst: Number(htAgainst),
        driveFileId: driveFileId.trim(),
        firstHalfOffsetSec: Number(firstHalfOffsetSec) || 0,
        secondHalfOffsetSec: Number(secondHalfOffsetSec) || 0,
        eventsStoragePath: signedEvents.storagePath,
        metadataStoragePath: signedMeta.storagePath,
      });
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['admin-matches'] });
      setResult(res);
      setFormError(null);
    },
    onError: (err) => {
      setResult(null);
      setFormError(err instanceof ApiError ? err.code : err instanceof Error ? err.message : 'UPLOAD_FAILED');
    },
  });

  if (clubsQuery.isLoading) return <LoadingState />;
  if (clubsQuery.error) return <ErrorState onRetry={() => void clubsQuery.refetch()} />;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            {t('admin.uploadTitle')}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('admin.uploadSubtitle')}</p>
        </div>
        {mode === 'mock' && (
          <button
            type="button"
            onClick={handleLoadDemoFixture}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
          >
            <FlaskConical className="h-4 w-4" />
            <span>{t('admin.loadDemoFixture')}</span>
          </button>
        )}
      </div>

      {/* Placeholder mapping notice */}
      <div className="rounded-xl border border-border bg-surface-muted/50 px-4 py-3 text-xs text-[var(--color-text-muted)]">
        CSV Mapping Layer: <span className="font-mono font-semibold">{CSV_MAPPING_STATUS}</span>{' '}
        (all column names live in <code>packages/shared/src/csvMapping.ts</code>).
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ingestMutation.mutate();
        }}
        className="space-y-6 rounded-xl border border-border bg-surface p-6"
      >
        {/* Required Match Metadata */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Club *
            </label>
            <select
              required
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="">Select Club...</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.config.clubName.en}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Match Date *
            </label>
            <input
              type="date"
              required
              value={matchDate}
              onChange={(e) => setMatchDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Season *
            </label>
            <input
              type="text"
              required
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Competition *
            </label>
            <input
              type="text"
              required
              value={competition}
              onChange={(e) => setCompetition(e.target.value)}
              placeholder="Egyptian Premier League"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Round *
            </label>
            <input
              type="text"
              required
              value={round}
              onChange={(e) => setRound(e.target.value)}
              placeholder="Round 16"
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Opponent *
            </label>
            <input
              type="text"
              required
              value={opponentName}
              onChange={(e) => setOpponentName(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Scores & Venue */}
        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Venue
            </label>
            <select
              value={isHome ? 'home' : 'away'}
              onChange={(e) => setIsHome(e.target.value === 'home')}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="home">Home</option>
              <option value="away">Away</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              FT Score (For) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={ftFor}
              onChange={(e) => setFtFor(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              FT Score (Against) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={ftAgainst}
              onChange={(e) => setFtAgainst(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              HT Score (For) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={htFor}
              onChange={(e) => setHtFor(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              HT Score (Against) *
            </label>
            <input
              type="number"
              min={0}
              required
              value={htAgainst}
              onChange={(e) => setHtAgainst(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Private Google Drive Video Link */}
        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              Google Drive File ID (MP4) *
            </label>
            <input
              type="text"
              required
              value={driveFileId}
              onChange={(e) => setDriveFileId(e.target.value)}
              placeholder="1AbCDefGhIjKlMn..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              1st Half Offset (sec)
            </label>
            <input
              type="number"
              min={0}
              value={firstHalfOffsetSec}
              onChange={(e) => setFirstHalfOffsetSec(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
              2nd Half Offset (sec)
            </label>
            <input
              type="number"
              min={0}
              value={secondHalfOffsetSec}
              onChange={(e) => setSecondHalfOffsetSec(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* CSV Files (Signed URL direct upload) */}
        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/30 p-5 text-center hover:border-accent">
            <FileSpreadsheet className="h-6 w-6 text-accent" />
            <span className="mt-2 text-sm font-medium text-[var(--color-text)]">
              {eventsFileName || 'Select events.csv *'}
            </span>
            <span className="mt-1 text-xs text-[var(--color-text-muted)]">
              Uploaded directly to storage via signed URL
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => readFileInput(e.target.files?.[0], 'events')}
            />
          </label>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/30 p-5 text-center hover:border-accent">
            <FileSpreadsheet className="h-6 w-6 text-accent" />
            <span className="mt-2 text-sm font-medium text-[var(--color-text)]">
              {metadataFileName || 'Select metadata.csv *'}
            </span>
            <span className="mt-1 text-xs text-[var(--color-text-muted)]">
              Attack directions & match metadata
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => readFileInput(e.target.files?.[0], 'metadata')}
            />
          </label>
        </div>

        {formError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={ingestMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            <span>{ingestMutation.isPending ? t('states.loading') : t('admin.ingestDraft')}</span>
          </button>
        </div>
      </form>

      {/* Immediate Ingestion Result */}
      {result && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={result.report.canPublish ? 'h-5 w-5 text-emerald-500' : 'h-5 w-5 text-amber-500'}
              />
              <span className="font-semibold text-[var(--color-text)]">
                Draft created: vs {result.match.opponentName} ({result.match.round})
              </span>
            </div>
            <Link
              to="/admin/review"
              className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              Open in Review & Publish →
            </Link>
          </div>
          <p className="mt-2 text-xs text-[var(--color-text-muted)]">
            Events parsed: {result.report.totals.totalEvents} · Errors: {result.report.errors.length}{' '}
            · Warnings: {result.report.warnings.length}
          </p>
        </div>
      )}
    </motion.div>
  );
}
