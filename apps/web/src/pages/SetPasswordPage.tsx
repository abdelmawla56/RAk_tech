import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../lib/apiClient';
import { RakTechLogo, RakTechWatermark } from '../components/RakTechBranding';

export function SetPasswordPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? 'invite-token';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    setLoading(true);
    try {
      await apiClient.setPassword(token, password);
      setDone(true);
    } catch {
      setError(t('auth.genericError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-8">
      <RakTechWatermark />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-sm">
        <RakTechLogo />
        <h1 className="mt-6 text-xl font-semibold text-[var(--color-text)]">
          {t('auth.setPasswordTitle')}
        </h1>
        <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">
          {t('auth.setPasswordSubtitle')}
        </p>

        {done ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              {t('auth.setPasswordSuccess')}
            </div>
            <Link
              to="/login"
              className="block w-full rounded-lg bg-accent px-4 py-2.5 text-center text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              {t('auth.signIn')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">
                {t('auth.newPassword')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">
                {t('auth.confirmPassword')}
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
            >
              {t('auth.setPasswordSubmit')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
