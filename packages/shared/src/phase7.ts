import { z } from 'zod';
import { computeAveragePositions, computePassingAnalytics, computeShootingAnalytics } from './matchCenter.js';
import { computeDefenceAnalytics } from './reportsAndPlayers.js';
import type { Match, MatchEvent, Player } from './schemas.js';
import { formatStatNumber } from './stats.js';

export const DrawingArrowSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('arrow'),
  x1: z.number().min(0).max(100),
  y1: z.number().min(0).max(100),
  x2: z.number().min(0).max(100),
  y2: z.number().min(0).max(100),
  color: z.string().default('#F59E0B'),
});

export const DrawingZoneSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('zone'),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(1).max(100),
  height: z.number().min(1).max(100),
  color: z.string().default('#14B8A6'),
});

export const DrawingTextSchema = z.object({
  id: z.string().min(1),
  kind: z.literal('text'),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  text: z.string().min(1).max(120),
  color: z.string().default('#FFFFFF'),
});

export const DrawingShapeSchema = z.discriminatedUnion('kind', [
  DrawingArrowSchema,
  DrawingZoneSchema,
  DrawingTextSchema,
]);
export type DrawingShape = z.infer<typeof DrawingShapeSchema>;

export const SaveAnnotationInputSchema = z.object({
  matchId: z.string().uuid(),
  title: z.string().min(1).max(120),
  shapes: z.array(DrawingShapeSchema),
});
export type SaveAnnotationInput = z.infer<typeof SaveAnnotationInputSchema>;

export interface GeneratedInsightDraft {
  category: string;
  contentEn: string;
  contentAr: string;
}

/**
 * Generates bilingual tactical insights where EVERY number is computed directly
 * from the match's calculated statistics (zero hallucinated figures).
 * Admin MUST review and approve these insights before the club can see them.
 */
export function generateStatGroundedInsights(params: {
  match: Match;
  events: ReadonlyArray<MatchEvent>;
  players: ReadonlyArray<Player>;
}): GeneratedInsightDraft[] {
  const { match, events, players } = params;
  const passing = computePassingAnalytics(events);
  const shooting = computeShootingAnalytics(events);
  const defence = computeDefenceAnalytics(events);
  const { shape } = computeAveragePositions(events, players);

  const xgDiff = Math.round((shooting.goals - shooting.totalXg) * 100) / 100;
  const xgDiffStr = `${xgDiff >= 0 ? '+' : ''}${formatStatNumber(xgDiff, 2)}`;

  return [
    {
      category: 'Shooting & xG',
      contentEn: `Against ${match.opponentName}, the team generated ${formatStatNumber(shooting.totalXg, 2)} xG (${formatStatNumber(shooting.totalXgot, 2)} xGOT) from ${formatStatNumber(shooting.totalShots)} shots (${formatStatNumber(shooting.onTarget)} on target), scoring ${formatStatNumber(shooting.goals)} goals (${xgDiffStr} vs xG).`,
      contentAr: `أمام ${match.opponentName}، صنع الفريق ${formatStatNumber(shooting.totalXg, 2)} xG و ${formatStatNumber(shooting.totalXgot, 2)} xGOT من ${formatStatNumber(shooting.totalShots)} تسديدات (${formatStatNumber(shooting.onTarget)} على المرمى) وسجل ${formatStatNumber(shooting.goals)} أهداف (${xgDiffStr} مقارنة بـ xG).`,
    },
    {
      category: 'Progression & Zone 14',
      contentEn: `Passing accuracy reached ${formatStatNumber(passing.accuracyPct, 1)}% (${formatStatNumber(passing.completed)}/${formatStatNumber(passing.attempted)}) with ${formatStatNumber(passing.progressive)} progressive passes, ${formatStatNumber(passing.zone14)} Zone 14 entries, and ${formatStatNumber(passing.boxEntries)} penalty box entries.`,
      contentAr: `بلغت دقة التمرير ${formatStatNumber(passing.accuracyPct, 1)}% (${formatStatNumber(passing.completed)}/${formatStatNumber(passing.attempted)}) مع ${formatStatNumber(passing.progressive)} تمريرة متقدمة، و${formatStatNumber(passing.zone14)} دخولاً إلى Zone 14، و${formatStatNumber(passing.boxEntries)} دخولاً إلى منطقة الجزاء.`,
    },
    {
      category: 'Shape & Pressing',
      contentEn: `Average team shape measured ${formatStatNumber(shape.teamDepthMeters, 1)} m depth by ${formatStatNumber(shape.teamWidthMeters, 1)} m width (DEF–ATT: ${formatStatNumber(shape.defToAttMeters, 1)} m), recording ${formatStatNumber(defence.recoveries)} recoveries (${formatStatNumber(defence.highRecoveries)} high recoveries) and ${formatStatNumber(defence.duelSuccessPct, 1)}% duel success.`,
      contentAr: `بلغ متوسط تمركز الفريق عمقاً قدره ${formatStatNumber(shape.teamDepthMeters, 1)} م وعرضاً ${formatStatNumber(shape.teamWidthMeters, 1)} م، مع تسجيل ${formatStatNumber(defence.recoveries)} استعادة للكرة (${formatStatNumber(defence.highRecoveries)} استعادة عالية) ونسبة نجاح في الثنائيات ${formatStatNumber(defence.duelSuccessPct, 1)}%.`,
    },
  ];
}
