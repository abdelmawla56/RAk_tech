import React from 'react';
import { AlertTriangle, Inbox, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function LoadingState({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface p-12 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
      <p className="mt-4 text-sm text-[var(--color-text-muted)]">
        {message ?? t('states.loading')}
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title?: string;
  description?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface p-12 text-center">
      <Inbox className="h-9 w-9 text-[var(--color-text-muted)] opacity-70" />
      <h3 className="mt-4 text-base font-semibold text-[var(--color-text)]">
        {title ?? t('states.emptyTitle')}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--color-text-muted)]">
        {description ?? t('states.emptyDescription')}
      </p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-surface p-12 text-center dark:border-red-900/50">
      <AlertTriangle className="h-9 w-9 text-red-500" />
      <h3 className="mt-4 text-base font-semibold text-[var(--color-text)]">
        {t('states.errorTitle')}
      </h3>
      {message && <p className="mt-1.5 max-w-md text-sm text-[var(--color-text-muted)]">{message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          {t('controls.retry')}
        </button>
      )}
    </div>
  );
}

export function AccessDeniedState() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface p-12 text-center">
      <ShieldAlert className="h-10 w-10 text-amber-500" />
      <h3 className="mt-4 text-base font-semibold text-[var(--color-text)]">
        {t('states.accessDeniedTitle')}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-[var(--color-text-muted)]">
        {t('states.accessDeniedDescription')}
      </p>
    </div>
  );
}
