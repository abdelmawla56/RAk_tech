import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import type { ChangeRequestStatus } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

export function AdminChangeRequestsPage() {
  const { accessToken } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [notes, setNotes] = useState<Record<string, string>>({});

  const clubsQuery = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken),
  });

  const requestsQuery = useQuery({
    queryKey: ['admin-change-requests'],
    queryFn: () => apiClient.listAdminChangeRequests(accessToken!),
    enabled: Boolean(accessToken),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      status,
      adminNote,
    }: {
      id: string;
      status: ChangeRequestStatus;
      adminNote: string;
    }) => apiClient.updateChangeRequest(accessToken!, id, { status, adminNote }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-change-requests'] });
    },
  });

  if (clubsQuery.isLoading || requestsQuery.isLoading) return <LoadingState />;
  if (clubsQuery.error || requestsQuery.error) {
    return <ErrorState onRetry={() => void requestsQuery.refetch()} />;
  }

  const clubMap = new Map((clubsQuery.data?.clubs ?? []).map((c) => [c.id, c]));
  const requests = requestsQuery.data?.requests ?? [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text)]">
          {t('admin.requestsTitle')}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('admin.requestsSubtitle')}</p>
      </div>

      {requests.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => {
            const club = clubMap.get(r.clubId);
            const noteVal = notes[r.id] ?? r.adminNote ?? '';
            return (
              <div
                key={r.id}
                className="rounded-xl border border-border bg-surface p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-accent">
                      {r.category}
                    </span>
                    <span className="mx-2 text-xs text-[var(--color-text-muted)]">·</span>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {club?.config.clubName.en ?? r.clubId}
                    </span>
                  </div>
                  <select
                    value={r.status}
                    disabled={updateMutation.isPending}
                    onChange={(e) =>
                      updateMutation.mutate({
                        id: r.id,
                        status: e.target.value as ChangeRequestStatus,
                        adminNote: noteVal,
                      })
                    }
                    className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="open">Open</option>
                    <option value="in_review">In Review</option>
                    <option value="resolved">Resolved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <p className="text-sm text-[var(--color-text)]">{r.description}</p>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <input
                    type="text"
                    value={noteVal}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    placeholder="Admin resolution note..."
                    className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: r.id,
                        status: r.status,
                        adminNote: noteVal,
                      })
                    }
                    className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
                  >
                    Save Note
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
