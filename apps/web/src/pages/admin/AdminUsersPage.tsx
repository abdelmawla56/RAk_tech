import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { MailPlus, ShieldCheck, ShieldOff } from 'lucide-react';
import { formatStatNumber, type Role } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiError } from '../../lib/apiClient';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';

export function AdminUsersPage() {
  const { accessToken, user: currentUser } = useAuth();
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [filterClubId, setFilterClubId] = useState<string>('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<Role>('TECH_STAFF');
  const [clubId, setClubId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const clubsQuery = useQuery({
    queryKey: ['admin-clubs'],
    queryFn: () => apiClient.listClubs(accessToken!),
    enabled: Boolean(accessToken),
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', filterClubId],
    queryFn: () => apiClient.listAdminUsers(accessToken!, filterClubId || undefined),
    enabled: Boolean(accessToken),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      apiClient.inviteUser(accessToken!, {
        email: email.trim(),
        fullName: fullName.trim(),
        role,
        clubId: role === 'ADMIN' ? null : clubId || null,
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
      setEmail('');
      setFullName('');
      setErrorMsg(null);
      setSuccessMsg(`Invited ${res.user.email}`);
    },
    onError: (err) => {
      setSuccessMsg(null);
      setErrorMsg(err instanceof ApiError ? err.code : 'INVITE_FAILED');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      apiClient.setUserActive(accessToken!, userId, isActive),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.code : 'UPDATE_FAILED');
    },
  });

  if (clubsQuery.isLoading || usersQuery.isLoading) return <LoadingState />;
  if (clubsQuery.error || usersQuery.error) {
    return <ErrorState onRetry={() => void usersQuery.refetch()} />;
  }

  const clubs = clubsQuery.data?.clubs ?? [];
  const users = usersQuery.data?.users ?? [];
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text)]">{t('admin.usersTitle')}</h1>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">{t('admin.usersSubtitle')}</p>
      </div>

      {/* Invite User Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          inviteMutation.mutate();
        }}
        className="rounded-xl border border-border bg-surface p-5"
      >
        <h2 className="text-sm font-semibold text-[var(--color-text)]">{t('admin.inviteUser')}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="email"
            required
            placeholder="user@club.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="TECH_STAFF">{t('roles.TECH_STAFF')}</option>
            <option value="BOARDROOM">{t('roles.BOARDROOM')}</option>
          </select>
          <select
            required={role !== 'ADMIN'}
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          >
            <option value="">Select Club...</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.config.clubName.en}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={inviteMutation.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
          >
            <MailPlus className="h-4 w-4" />
            <span>{t('admin.inviteUser')}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
            {successMsg}
          </div>
        )}
      </form>

      {/* Seat Quota Cards per Club */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {clubs.map((c) => {
          const activeCount = users.filter((u) => u.clubId === c.id && u.isActive).length;
          return (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3"
            >
              <div className="text-sm font-medium text-[var(--color-text)]">
                {c.config.clubName.en}
              </div>
              <div className="text-xs font-semibold text-[var(--color-text-muted)]">
                {formatStatNumber(activeCount)} / {formatStatNumber(c.maxUsers)} seats
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter & Table */}
      <div className="rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <span className="text-sm font-semibold text-[var(--color-text)]">
            Accounts ({formatStatNumber(users.length)})
          </span>
          <select
            value={filterClubId}
            onChange={(e) => setFilterClubId(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs"
          >
            <option value="">All Clubs</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.config.clubName.en}
              </option>
            ))}
          </select>
        </div>

        {users.length === 0 ? (
          <div className="p-6">
            <EmptyState />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-border bg-surface-muted/50 text-xs text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-4 py-3 text-start font-medium">User</th>
                  <th className="px-4 py-3 text-start font-medium">Role</th>
                  <th className="px-4 py-3 text-start font-medium">Club</th>
                  <th className="px-4 py-3 text-start font-medium">Status</th>
                  <th className="px-4 py-3 text-end font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => {
                  const club = u.clubId ? clubMap.get(u.clubId) : null;
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--color-text)]">{u.fullName}</div>
                        <div className="text-xs text-[var(--color-text-muted)]">{u.email}</div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">{t(`roles.${u.role}`)}</td>
                      <td className="px-4 py-3 text-xs text-[var(--color-text-muted)]">
                        {club ? club.config.clubName.en : 'RakTech Sports'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={[
                            'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            u.isActive
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
                          ].join(' ')}
                        >
                          {u.isActive ? t('admin.active') : t('admin.disabled')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={toggleMutation.isPending}
                            onClick={() =>
                              toggleMutation.mutate({ userId: u.id, isActive: !u.isActive })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-surface-muted"
                          >
                            {u.isActive ? (
                              <>
                                <ShieldOff className="h-3.5 w-3.5 text-red-500" />
                                <span>{t('admin.disable')}</span>
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                                <span>{t('admin.enable')}</span>
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}
