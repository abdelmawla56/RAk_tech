import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';

export function InsightsBanner({ matchId }: { matchId: string }) {
  const { accessToken } = useAuth();
  const { i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';

  const query = useQuery({
    queryKey: ['match-insights', matchId],
    queryFn: () => apiClient.listAiInsights(accessToken!, matchId),
    enabled: Boolean(accessToken && matchId),
  });

  const insights = query.data?.insights ?? [];
  if (insights.length === 0) return null;

  return (
    <div className="rounded-xl border border-accent/30 bg-accent/5 p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold text-accent">
        <Sparkles className="h-4 w-4" />
        <span>RakTech Verified Tactical Insights (Stat-Grounded & Admin-Approved)</span>
      </div>
      <div className="grid gap-2.5 md:grid-cols-2">
        {insights.map((ins) => (
          <div key={ins.id} className="rounded-lg border border-border bg-surface p-3 text-xs">
            <div className="font-semibold text-[var(--color-text)]">{ins.category}</div>
            <p className="mt-1 leading-relaxed text-[var(--color-text-muted)]">
              {isArabic ? ins.contentAr : ins.contentEn}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
