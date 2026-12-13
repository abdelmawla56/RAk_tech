import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  computeAveragePositions,
  computePassingAnalytics,
  filterPassesByCategory,
  formatStatNumber,
  type MatchEvent,
  type PassCategoryFilter,
  type Player,
} from '@raktech/shared';
import { FootballPitch, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

interface PassingTabProps {
  events: MatchEvent[];
  players: Player[];
  onSelectEvent?: (ev: MatchEvent) => void;
}

const PASS_CATEGORIES: ReadonlyArray<{ key: PassCategoryFilter; label: string }> = [
  { key: 'all', label: 'All Passes' },
  { key: 'progressive', label: 'Progressive' },
  { key: 'key', label: 'Key Passes' },
  { key: 'zone14', label: 'Zone 14' },
  { key: 'halfSpaces', label: 'Half Spaces' },
  { key: 'box', label: 'Penalty Box' },
  { key: 'crosses', label: 'Crosses' },
];

export function PassingTab({ events, players, onSelectEvent }: PassingTabProps) {
  const [viewMode, setViewMode] = useState<'network' | 'arrows' | 'matrix'>('network');
  const [category, setCategory] = useState<PassCategoryFilter>('all');

  const passing = useMemo(() => computePassingAnalytics(events), [events]);
  const { positions } = useMemo(() => computeAveragePositions(events, players), [events, players]);
  const filteredPasses = useMemo(
    () => filterPassesByCategory(events, category),
    [events, category],
  );

  const posMap = useMemo(() => new Map(positions.map((p) => [p.playerId, p])), [positions]);
  const activePlayers = useMemo(() => positions.slice(0, 11), [positions]);

  const summaryCards = [
    { label: 'Pass Accuracy', value: `${formatStatNumber(passing.accuracyPct, 1)}%` },
    { label: 'Progressive', value: formatStatNumber(passing.progressive) },
    { label: 'Key Passes', value: formatStatNumber(passing.keyPasses) },
    { label: 'Zone 14', value: formatStatNumber(passing.zone14) },
    { label: 'Half Spaces', value: formatStatNumber(passing.halfSpaces) },
    { label: 'Box Entries', value: formatStatNumber(passing.boxEntries) },
    { label: 'Crosses', value: formatStatNumber(passing.crosses) },
  ];

  const maxLinkCount = Math.max(1, ...passing.links.map((l) => l.count));

  return (
    <div className="space-y-5">
      {/* Passing KPI strip */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
        {summaryCards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border bg-surface p-3.5">
            <div className="text-[11px] text-[var(--color-text-muted)]">{c.label}</div>
            <div className="mt-1 text-lg font-bold text-[var(--color-text)]">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Mode Switch + Category Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {(['network', 'arrows', 'matrix'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={[
                'rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors',
                viewMode === m
                  ? 'bg-accent text-accent-foreground'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
              ].join(' ')}
            >
              {m === 'network' ? 'Pass Network' : m === 'arrows' ? 'Pass Map' : 'Pass Matrix'}
            </button>
          ))}
        </div>

        {viewMode === 'arrows' && (
          <div className="flex flex-wrap gap-1.5">
            {PASS_CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={[
                  'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                  category === c.key
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-border bg-surface text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                ].join(' ')}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* View Content */}
      {viewMode === 'matrix' ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface p-4">
          <table className="w-full text-center text-xs">
            <thead>
              <tr className="border-b border-border text-[var(--color-text-muted)]">
                <th className="p-2 text-start font-semibold">From \ To</th>
                {activePlayers.map((p) => (
                  <th key={p.playerId} className="p-2 font-semibold">
                    #{p.shirtNumber ?? '?'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {activePlayers.map((rowP) => (
                <tr key={rowP.playerId}>
                  <td className="p-2 text-start font-medium text-[var(--color-text)] whitespace-nowrap">
                    #{rowP.shirtNumber ?? '?'} {rowP.fullName.replace(' (Demo)', '')}
                  </td>
                  {activePlayers.map((colP) => {
                    const count = passing.matrix[rowP.playerId]?.[colP.playerId] ?? 0;
                    const opacity = count > 0 ? Math.min(0.85, 0.15 + (count / maxLinkCount) * 0.7) : 0;
                    return (
                      <td key={colP.playerId} className="p-1.5">
                        <div
                          className="mx-auto flex h-7 w-7 items-center justify-center rounded font-semibold"
                          style={
                            count > 0
                              ? {
                                  backgroundColor: 'var(--color-accent)',
                                  opacity,
                                  color: 'var(--color-accent-foreground)',
                                }
                              : undefined
                          }
                        >
                          {rowP.playerId === colP.playerId ? '·' : count > 0 ? count : ''}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-surface p-4">
          <FootballPitch
            showZone14={viewMode === 'arrows' && category === 'zone14'}
            showHalfSpaces={viewMode === 'arrows' && category === 'halfSpaces'}
          >
            {viewMode === 'network' ? (
              <>
                {/* Weighted Pass Links */}
                {passing.links.map((link) => {
                  const from = posMap.get(link.fromPlayerId);
                  const to = posMap.get(link.toPlayerId);
                  if (!from || !to) return null;
                  const strokeWidth = 0.3 + (link.count / maxLinkCount) * 1.4;
                  return (
                    <motion.line
                      key={`${link.fromPlayerId}-${link.toPlayerId}`}
                      x1={toPitchX(from.avgX)}
                      y1={toPitchY(from.avgY)}
                      x2={toPitchX(to.avgX)}
                      y2={toPitchY(to.avgY)}
                      stroke="#ffffff"
                      strokeOpacity={0.25 + (link.count / maxLinkCount) * 0.55}
                      strokeWidth={strokeWidth}
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.35 }}
                    >
                      <title>
                        #{from.shirtNumber} → #{to.shirtNumber}: {link.count} passes
                      </title>
                    </motion.line>
                  );
                })}

                {/* Player Nodes */}
                {positions.map((p) => (
                  <g
                    key={p.playerId}
                    transform={`translate(${toPitchX(p.avgX)}, ${toPitchY(p.avgY)})`}
                  >
                    <circle
                      r={2.4}
                      fill="var(--color-accent)"
                      stroke="#ffffff"
                      strokeWidth="0.5"
                    />
                    <text
                      y={0.8}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="2.1"
                      fontWeight="700"
                    >
                      {p.shirtNumber ?? '?'}
                    </text>
                  </g>
                ))}
              </>
            ) : (
              /* Filtered Pass Arrows */
              <>
                <defs>
                  <marker
                    id="pass-arrow"
                    markerWidth="4"
                    markerHeight="4"
                    refX="3"
                    refY="2"
                    orient="auto"
                  >
                    <path d="M0,0 L4,2 L0,4 Z" fill="var(--color-accent)" />
                  </marker>
                </defs>
                {filteredPasses.map((p, idx) => {
                  if (
                    p.startX === null ||
                    p.startY === null ||
                    p.endX === null ||
                    p.endY === null
                  ) {
                    return null;
                  }
                  const isComplete = p.result === 'complete' || p.result === 'success';
                  return (
                    <motion.line
                      key={p.id}
                      x1={toPitchX(p.startX)}
                      y1={toPitchY(p.startY)}
                      x2={toPitchX(p.endX)}
                      y2={toPitchY(p.endY)}
                      stroke={isComplete ? 'var(--color-accent)' : '#94A3B8'}
                      strokeOpacity={isComplete ? 0.85 : 0.45}
                      strokeWidth={p.flags.isKeyPass ? 0.75 : 0.45}
                      markerEnd={isComplete ? 'url(#pass-arrow)' : undefined}
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 0.28, delay: Math.min(idx * 0.008, 0.25) }}
                      className="cursor-pointer"
                      onClick={() => onSelectEvent?.(p)}
                    >
                      <title>
                        {p.minute}&apos; · {p.result ?? 'pass'}
                      </title>
                    </motion.line>
                  );
                })}
              </>
            )}
          </FootballPitch>
        </div>
      )}
    </div>
  );
}
