import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Plus, Save, Check } from 'lucide-react';
import { formatStatNumber, type Club, type ClubConfig } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiError } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

const DEFAULT_NEW_CLUB_CONFIG: ClubConfig = {
  clubName: { en: '', ar: '' },
  shortName: { en: '', ar: '' },
  logoUrl: '/demo/logos/club-a.svg',
  logoDarkUrl: '/demo/logos/club-a.svg',
  theme: {
    accentColor: '#0D9488',
    accentHoverColor: '#0F766E',
    accentForeground: '#FFFFFF',
  },
  defaults: {
    locale: 'en',
    colorMode: 'light',
    videoSeekPaddingSec: 5,
  },
  features: {
    boardroomEnabled: true,
    tacticalDrawingEnabled: true,
    pdfExportEnabled: true,
    aiInsightsEnabled: true,
  },
};

export function AdminClubsPage() {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Editor form state
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [maxUsers, setMaxUsers] = useState(10);
  const [driveFolderId, setDriveFolderId] = useState('');
  const [config, setConfig] = useState<ClubConfig>(DEFAULT_NEW_CLUB_CONFIG);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clubsQuery = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken),
  });

  const clubs = clubsQuery.data?.clubs ?? [];

  const selectClub = (club: Club) => {
    setCreating(false);
    setSelectedClubId(club.id);
    setSlug(club.slug);
    setName(club.name);
    setMaxUsers(club.maxUsers);
    setDriveFolderId(club.driveFolderId ?? '');
    setConfig(club.config);
    setFeedback(null);
    setErrorMsg(null);
  };

  const startCreate = () => {
    setCreating(true);
    setSelectedClubId(null);
    setSlug('');
    setName('');
    setMaxUsers(10);
    setDriveFolderId('');
    setConfig(DEFAULT_NEW_CLUB_CONFIG);
    setFeedback(null);
    setErrorMsg(null);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (creating) {
        return apiClient.createClub(accessToken!, {
          slug: slug.trim().toLowerCase(),
          name: name.trim(),
          maxUsers,
          driveFolderId: driveFolderId.trim() || null,
          config,
        });
      }
      if (!selectedClubId) throw new Error('NO_CLUB_SELECTED');
      return apiClient.updateClub(accessToken!, selectedClubId, {
        name: name.trim(),
        maxUsers,
        driveFolderId: driveFolderId.trim() || null,
        config,
      });
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['admin-clubs'] });
      setCreating(false);
      setSelectedClubId(res.club.id);
      setFeedback(t('admin.saved'));
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.code : 'SAVE_FAILED');
      setFeedback(null);
    },
  });

  if (clubsQuery.isLoading) return <LoadingState />;
  if (clubsQuery.error) {
    return <ErrorState onRetry={() => void clubsQuery.refetch()} />;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            {t('admin.clubsTitle')}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('admin.clubsSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
        >
          <Plus className="h-4 w-4" />
          <span>{t('admin.newClub')}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Club List */}
        <div className="space-y-2.5 lg:col-span-5">
          {clubs.length === 0 ? (
            <EmptyState />
          ) : (
            clubs.map((club) => {
              const active = !creating && selectedClubId === club.id;
              return (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => selectClub(club)}
                  className={[
                    'flex w-full items-center justify-between rounded-xl border p-4 text-start transition-colors',
                    active
                      ? 'border-accent bg-accent/5'
                      : 'border-border bg-surface hover:border-accent/50',
                  ].join(' ')}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={club.config.logoUrl}
                      alt={club.name}
                      className="h-10 w-10 shrink-0 rounded-lg object-contain"
                    />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--color-text)]">
                        {club.config.clubName.en}
                      </div>
                      <div className="truncate text-xs text-[var(--color-text-muted)]">
                        /{club.slug} · max_users: {formatStatNumber(club.maxUsers)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-border"
                    style={{ backgroundColor: club.config.theme.accentColor }}
                  />
                </button>
              );
            })
          )}
        </div>

        {/* Config Form */}
        <div className="rounded-xl border border-border bg-surface p-6 lg:col-span-7">
          {!creating && !selectedClubId ? (
            <EmptyState
              title="Select a club to edit"
              description="Choose a club from the left or click New Club to configure branding, seat limits, and feature flags."
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between border-b border-border pb-4">
                <h2 className="text-base font-semibold text-[var(--color-text)]">
                  {creating ? t('admin.newClub') : config.clubName.en || name}
                </h2>
                <span
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    backgroundColor: config.theme.accentColor,
                    color: config.theme.accentForeground,
                  }}
                >
                  Live Accent Preview
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Slug (lowercase)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!creating}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="club-slug"
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Internal Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Club Name (EN)
                  </label>
                  <input
                    type="text"
                    required
                    value={config.clubName.en}
                    onChange={(e) =>
                      setConfig({ ...config, clubName: { ...config.clubName, en: e.target.value } })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Club Name (AR)
                  </label>
                  <input
                    type="text"
                    required
                    dir="rtl"
                    value={config.clubName.ar}
                    onChange={(e) =>
                      setConfig({ ...config, clubName: { ...config.clubName, ar: e.target.value } })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Short Name (EN)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={12}
                    value={config.shortName.en}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        shortName: { ...config.shortName, en: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Short Name (AR)
                  </label>
                  <input
                    type="text"
                    required
                    dir="rtl"
                    maxLength={16}
                    value={config.shortName.ar}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        shortName: { ...config.shortName, ar: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Logo URL
                  </label>
                  <input
                    type="text"
                    required
                    value={config.logoUrl}
                    onChange={(e) => setConfig({ ...config, logoUrl: e.target.value })}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Max Users (Seat Limit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={maxUsers}
                    onChange={(e) => setMaxUsers(Number(e.target.value))}
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.theme.accentColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          theme: { ...config.theme, accentColor: e.target.value },
                        })
                      }
                      className="h-9 w-12 cursor-pointer rounded border border-border bg-surface"
                    />
                    <input
                      type="text"
                      value={config.theme.accentColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          theme: { ...config.theme, accentColor: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Accent Hover Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.theme.accentHoverColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          theme: { ...config.theme, accentHoverColor: e.target.value },
                        })
                      }
                      className="h-9 w-12 cursor-pointer rounded border border-border bg-surface"
                    />
                    <input
                      type="text"
                      value={config.theme.accentHoverColor}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          theme: { ...config.theme, accentHoverColor: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-muted)]">
                    Private Google Drive Folder ID
                  </label>
                  <input
                    type="text"
                    value={driveFolderId}
                    onChange={(e) => setDriveFolderId(e.target.value)}
                    placeholder="drive-folder-id"
                    className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {errorMsg}
                </div>
              )}
              {feedback && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Check className="h-4 w-4" />
                  <span>{feedback}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>{t('admin.saveConfig')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </motion.div>
  );
}
