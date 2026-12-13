import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Briefcase,
  Building2,
  CheckCircle2,
  FileUp,
  Globe,
  LogOut,
  Menu,
  MessageSquareWarning,
  Moon,
  Sun,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { switchLocale } from '../i18n';
import { RakTechLogo, RakTechWatermark } from './RakTechBranding';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavItems(role: 'ADMIN' | 'TECH_STAFF' | 'BOARDROOM'): NavItem[] {
  if (role === 'ADMIN') {
    return [
      { to: '/admin/clubs', labelKey: 'nav.adminClubs', icon: Building2 },
      { to: '/admin/users', labelKey: 'nav.adminUsers', icon: UserCog },
      { to: '/admin/upload', labelKey: 'nav.adminUpload', icon: FileUp },
      { to: '/admin/review', labelKey: 'nav.adminReview', icon: CheckCircle2 },
      { to: '/admin/requests', labelKey: 'nav.adminRequests', icon: MessageSquareWarning },
    ];
  }
  if (role === 'BOARDROOM') {
    return [{ to: '/boardroom', labelKey: 'nav.boardroom', icon: Briefcase }];
  }
  // TECH_STAFF: matches, players, season — NO boardroom
  return [
    { to: '/season', labelKey: 'nav.season', icon: TrendingUp },
    { to: '/match-center', labelKey: 'nav.matchCenter', icon: Activity },
    { to: '/players', labelKey: 'nav.players', icon: Users },
  ];
}

export function AppShell() {
  const { user, club, mode, logout } = useAuth();
  const { colorMode, toggleColorMode } = useTheme();
  const { t, i18n } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const navItems = getNavItems(user.role);
  const isArabic = i18n.language === 'ar';
  const clubDisplayName = club
    ? isArabic
      ? club.config.clubName.ar
      : club.config.clubName.en
    : null;

  const handleToggleLocale = () => {
    switchLocale(isArabic ? 'en' : 'ar');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Top Brand Header: RakTech Sports + Logged-in Club ONLY */}
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <RakTechLogo />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-surface-muted lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Club Identity Pill (for non-Admin users) */}
      {user.role !== 'ADMIN' && club && (
        <div className="mx-4 mt-4 flex items-center gap-3 rounded-xl border border-border bg-surface-muted/60 px-3.5 py-3">
          <img
            src={colorMode === 'dark' ? club.config.logoDarkUrl ?? club.config.logoUrl : club.config.logoUrl}
            alt={clubDisplayName ?? club.name}
            className="h-9 w-9 shrink-0 rounded-lg object-contain"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-[var(--color-text)]">
              {clubDisplayName}
            </div>
            <div className="text-xs text-[var(--color-text-muted)]">{t(`roles.${user.role}`)}</div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-accent text-accent-foreground shadow-sm'
                    : 'text-[var(--color-text-muted)] hover:bg-surface-muted hover:text-[var(--color-text)]',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t(item.labelKey)}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Footer User & Sign Out */}
      <div className="border-t border-border p-4">
        <div className="mb-3 min-w-0 px-1">
          <div className="truncate text-sm font-medium text-[var(--color-text)]">
            {user.fullName}
          </div>
          <div className="truncate text-xs text-[var(--color-text-muted)]">{user.email}</div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-[var(--color-text)] transition-colors hover:bg-surface-muted"
        >
          <LogOut className="h-4 w-4" />
          <span>{t('auth.signOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <RakTechWatermark />

      {/* Desktop Side Navigation */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-64 border-e border-border bg-surface lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
            />
            <motion.aside
              initial={{ x: isArabic ? 260 : -260 }}
              animate={{ x: 0 }}
              exit={{ x: isArabic ? 260 : -260 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="fixed inset-y-0 start-0 z-50 w-64 border-e border-border bg-surface shadow-xl lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="relative z-10 flex min-h-screen flex-col lg:ps-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-border p-2 text-[var(--color-text)] hover:bg-surface-muted lg:hidden"
              aria-label={t('controls.menu')}
            >
              <Menu className="h-5 w-5" />
            </button>
            {mode === 'mock' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/60 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {t('app.demoBadge')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Language Switcher (EN / AR without reload) */}
            <button
              type="button"
              onClick={handleToggleLocale}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-[var(--color-text)] transition-colors hover:bg-surface-muted"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{t('controls.switchLanguage')}</span>
            </button>

            {/* Light / Dark Mode Switcher */}
            <button
              type="button"
              onClick={toggleColorMode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface p-2 text-[var(--color-text)] transition-colors hover:bg-surface-muted"
              aria-label={colorMode === 'dark' ? t('controls.lightMode') : t('controls.darkMode')}
              title={colorMode === 'dark' ? t('controls.lightMode') : t('controls.darkMode')}
            >
              {colorMode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
