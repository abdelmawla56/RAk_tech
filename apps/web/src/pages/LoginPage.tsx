import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Globe, Moon, Sun, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { switchLocale } from '../i18n';
import { apiClient, ApiError, type DemoAccountItem } from '../lib/apiClient';
import { RakTechLogo, RakTechWatermark } from '../components/RakTechBranding';

function homeRouteForRole(role: 'ADMIN' | 'TECH_STAFF' | 'BOARDROOM') {
  if (role === 'ADMIN') return '/admin/clubs';
  if (role === 'BOARDROOM') return '/boardroom';
  return '/season';
}

export function LoginPage() {
  const { login, mode, user } = useAuth();
  const { colorMode, toggleColorMode } = useTheme();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountItem[]>([]);

  const isArabic = i18n.language === 'ar';

  useEffect(() => {
    if (user) {
      navigate(homeRouteForRole(user.role), { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    if (mode !== 'mock') return;
    apiClient
      .listDemoAccounts()
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => setDemoAccounts([]));
  }, [mode]);

  async function doLogin(targetEmail: string, targetPassword: string) {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const session = await login(targetEmail, targetPassword);
      navigate(homeRouteForRole(session.user.role), { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ACCOUNT_DISABLED' || err.code === 'CLUB_DISABLED') {
          setErrorMsg(t('auth.accountDisabled'));
        } else if (err.code === 'INVALID_CREDENTIALS') {
          setErrorMsg(t('auth.invalidCredentials'));
        } else {
          setErrorMsg(t('auth.genericError'));
        }
      } else {
        setErrorMsg(t('auth.genericError'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void doLogin(email, password);
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[var(--color-bg)] px-4 py-6">
      <RakTechWatermark />

      {/* Top Controls */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between">
        <RakTechLogo />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => switchLocale(isArabic ? 'en' : 'ar')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-[var(--color-text)] hover:bg-surface-muted"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{t('controls.switchLanguage')}</span>
          </button>
          <button
            type="button"
            onClick={toggleColorMode}
            className="rounded-lg border border-border bg-surface p-2 text-[var(--color-text)] hover:bg-surface-muted"
            aria-label="Toggle theme"
          >
            {colorMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Center Content */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative z-10 mx-auto my-8 grid w-full max-w-5xl gap-8 lg:grid-cols-12"
      >
        {/* Sign-in Card */}
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8 lg:col-span-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
            {t('auth.signIn')}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">{t('app.tagline')}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">
                {t('auth.email')}
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@club.com"
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-sm font-medium text-[var(--color-text)]">
                  {t('auth.password')}
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  {t('auth.forgotPassword')}
                </Link>
              </div>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-[var(--color-text)] outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {submitting ? t('states.loading') : t('auth.signIn')}
            </button>
          </form>

          <p className="mt-6 border-t border-border pt-4 text-xs text-[var(--color-text-muted)]">
            {t('auth.noPublicSignup')}
          </p>
        </div>

        {/* Mock Mode Demo Accounts Panel */}
        {mode === 'mock' && (
          <div className="rounded-2xl border border-amber-200 bg-surface p-6 shadow-sm dark:border-amber-900/50 sm:p-8 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                {t('auth.demoAccountsTitle')}
              </h2>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {t('app.demoBadge')}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {t('auth.demoAccountsSubtitle')}
            </p>

            <div className="mt-4 space-y-2.5">
              {demoAccounts.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => void doLogin(acct.email, acct.password)}
                  className="group flex w-full items-center justify-between rounded-xl border border-border bg-surface-muted/40 px-4 py-3 text-start transition-colors hover:border-accent hover:bg-surface-muted"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: acct.accentColor }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--color-text)]">
                        {isArabic ? acct.clubNameAr : acct.clubNameEn}
                      </div>
                      <div className="truncate text-xs text-[var(--color-text-muted)]">
                        {t(`roles.${acct.role}`)} · {acct.email}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                </button>
              ))}
            </div>
          </div>
        )}
      </motion.div>

      <div className="relative z-10 text-center text-xs text-[var(--color-text-muted)]">
        © {new Date().getFullYear()} RakTech Sports
      </div>
    </div>
  );
}
