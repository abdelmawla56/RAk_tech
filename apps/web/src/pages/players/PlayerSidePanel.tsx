import React from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, X } from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import { formatStatNumber, type PlayerProfileSummary } from '@raktech/shared';
import { Pitch18ZonesHeatmap } from '../../components/pitch/Pitch18ZonesHeatmap';

interface PlayerSidePanelProps {
  profile: PlayerProfileSummary | null;
  onClose: () => void;
}

export function PlayerSidePanel({ profile, onClose }: PlayerSidePanelProps) {
  return (
    <AnimatePresence>
      {profile && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: 440 }}
            animate={{ x: 0 }}
            exit={{ x: 440 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="fixed inset-y-0 end-0 z-50 flex w-full max-w-lg flex-col border-s border-border bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--color-text)]">
                  #{profile.player.shirtNumber ?? '?'} {profile.player.fullName}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {profile.player.position ?? 'Player'} · {formatStatNumber(profile.minutesPlayed)} mins
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-surface-muted"
                aria-label="Close player panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Key Per 90 KPIs */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
                  <div className="text-[11px] text-[var(--color-text-muted)]">xG Per 90</div>
                  <div className="mt-1 text-lg font-bold">{formatStatNumber(profile.xgPer90, 2)}</div>
                </div>
                <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Pass Acc</div>
                  <div className="mt-1 text-lg font-bold">
                    {formatStatNumber(profile.passAccuracyPct, 1)}%
                  </div>
                </div>
                <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
                  <div className="text-[11px] text-[var(--color-text-muted)]">Dist Per 90</div>
                  <div className="mt-1 text-lg font-bold">
                    {formatStatNumber(profile.distancePer90Km, 1)} km
                  </div>
                </div>
              </div>

              {/* Radar */}
              <div className="rounded-xl border border-border bg-surface p-4">
                <h3 className="text-xs font-semibold text-[var(--color-text-muted)]">
                  Performance Radar (Normalized 0–100)
                </h3>
                <div className="mt-2 h-56 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={profile.radar}>
                      <PolarGrid stroke="var(--color-border)" />
                      <PolarAngleAxis
                        dataKey="metric"
                        tick={{ fontSize: 10, fill: 'var(--color-text-muted)' }}
                      />
                      <Radar
                        dataKey="value"
                        stroke="var(--color-accent)"
                        fill="var(--color-accent)"
                        fillOpacity={0.3}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Heatmap */}
              <div className="rounded-xl border border-border bg-surface p-4">
                <h3 className="mb-2 text-xs font-semibold text-[var(--color-text-muted)]">
                  18-Zone Activity Heatmap
                </h3>
                <Pitch18ZonesHeatmap zones={profile.heatmap18} showNumbers={false} />
              </div>
            </div>

            {/* Footer CTA */}
            <div className="border-t border-border p-4">
              <Link
                to={`/players/${profile.player.id}`}
                onClick={onClose}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground hover:bg-accent-hover"
              >
                <span>Open Full Player Profile</span>
                <ExternalLink className="h-4 w-4" />
              </Link>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
