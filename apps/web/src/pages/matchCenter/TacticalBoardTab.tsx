import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Download,
  Eye,
  EyeOff,
  Save,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import type { Annotation, DrawingShape } from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { FootballPitch, PITCH_HEIGHT, PITCH_WIDTH, toPitchX, toPitchY } from '../../components/pitch/FootballPitch';

type ToolKind = 'arrow' | 'zone' | 'text';

interface TacticalBoardTabProps {
  matchId: string;
}

export function TacticalBoardTab({ matchId }: TacticalBoardTabProps) {
  const { accessToken } = useAuth();
  const qc = useQueryClient();

  const [tool, setTool] = useState<ToolKind>('arrow');
  const [color, setColor] = useState('#F59E0B');
  const [textDraft, setTextDraft] = useState('Pressing Trap');
  const [title, setTitle] = useState('');
  const [shapes, setShapes] = useState<DrawingShape[]>([]);
  const [visible, setVisible] = useState(true);
  const [pendingStart, setPendingStart] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const annotationsQuery = useQuery({
    queryKey: ['annotations', matchId],
    queryFn: () => apiClient.listAnnotations(accessToken!, matchId),
    enabled: Boolean(accessToken && matchId),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiClient.saveAnnotation(accessToken!, matchId, {
        title: title.trim() || `Tactical Note ${new Date().toLocaleTimeString()}`,
        shapes,
      }),
    onSuccess: () => {
      setTitle('');
      void qc.invalidateQueries({ queryKey: ['annotations', matchId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.deleteAnnotation(accessToken!, id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['annotations', matchId] });
    },
  });

  const loadAnnotation = (ann: Annotation) => {
    const loaded = Array.isArray(ann.payload.shapes) ? (ann.payload.shapes as DrawingShape[]) : [];
    setShapes(loaded);
    setTitle(ann.title);
    setVisible(true);
    setPendingStart(null);
  };

  const handlePitchClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * 109 - 2;
    const relY = ((e.clientY - rect.top) / rect.height) * 72 - 2;
    const normX = Math.max(0, Math.min(100, Math.round((relX / PITCH_WIDTH) * 100 * 10) / 10));
    const normY = Math.max(0, Math.min(100, Math.round((relY / PITCH_HEIGHT) * 100 * 10) / 10));

    if (tool === 'text') {
      if (!textDraft.trim()) return;
      setShapes((prev) => [
        ...prev,
        { id: `t-${Date.now()}`, kind: 'text', x: normX, y: normY, text: textDraft.trim(), color },
      ]);
      return;
    }

    if (!pendingStart) {
      setPendingStart({ x: normX, y: normY });
      return;
    }

    if (tool === 'arrow') {
      setShapes((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          kind: 'arrow',
          x1: pendingStart.x,
          y1: pendingStart.y,
          x2: normX,
          y2: normY,
          color,
        },
      ]);
    } else if (tool === 'zone') {
      const x = Math.min(pendingStart.x, normX);
      const y = Math.min(pendingStart.y, normY);
      const width = Math.max(4, Math.abs(normX - pendingStart.x));
      const height = Math.max(4, Math.abs(normY - pendingStart.y));
      setShapes((prev) => [
        ...prev,
        { id: `z-${Date.now()}`, kind: 'zone', x, y, width, height, color },
      ]);
    }
    setPendingStart(null);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ matchId, title, shapes }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tactical-drawing-${matchId.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saved = annotationsQuery.data?.annotations ?? [];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['arrow', 'Arrow (2 clicks)', ArrowUpRight],
              ['zone', 'Zone (2 clicks)', Square],
              ['text', 'Text (1 click)', Type],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTool(k);
                setPendingStart(null);
              }}
              className={[
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                tool === k
                  ? 'bg-accent text-accent-foreground'
                  : 'border border-border bg-surface text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
              ].join(' ')}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}

          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Drawing color"
            className="h-8 w-10 cursor-pointer rounded border border-border bg-surface"
          />

          {tool === 'text' && (
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Label text..."
              className="rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted"
          >
            {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>{visible ? 'Hide' : 'Show'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShapes((prev) => prev.slice(0, -1))}
            disabled={shapes.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={shapes.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Interactive Pitch Canvas */}
        <div ref={containerRef} className="rounded-xl border border-border bg-surface p-4 lg:col-span-8">
          <div className="mb-2 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span>
              {pendingStart
                ? 'Click destination point on the pitch to finish shape...'
                : 'Click on the pitch to place tactical drawings (always left-to-right).'}
            </span>
            <span>{shapes.length} shapes</span>
          </div>

          <FootballPitch>
            <defs>
              <marker
                id="draw-arrowhead"
                markerWidth="5"
                markerHeight="5"
                refX="3.5"
                refY="2.5"
                orient="auto"
              >
                <path d="M0,0 L5,2.5 L0,5 Z" fill="#F59E0B" />
              </marker>
            </defs>

            {/* Transparent click capture surface */}
            <rect
              x={0}
              y={0}
              width={PITCH_WIDTH}
              height={PITCH_HEIGHT}
              fill="transparent"
              className="cursor-crosshair"
              onClick={handlePitchClick}
            />

            {pendingStart && (
              <circle
                cx={toPitchX(pendingStart.x)}
                cy={toPitchY(pendingStart.y)}
                r={1.3}
                fill={color}
                stroke="#ffffff"
                strokeWidth="0.4"
              />
            )}

            {visible &&
              shapes.map((s) => {
                if (s.kind === 'zone') {
                  return (
                    <rect
                      key={s.id}
                      x={toPitchX(s.x)}
                      y={toPitchY(s.y)}
                      width={toPitchX(s.width)}
                      height={toPitchY(s.height)}
                      fill={s.color}
                      fillOpacity={0.28}
                      stroke={s.color}
                      strokeWidth="0.6"
                      strokeDasharray="1.5 1"
                      pointerEvents="none"
                    />
                  );
                }
                if (s.kind === 'arrow') {
                  return (
                    <line
                      key={s.id}
                      x1={toPitchX(s.x1)}
                      y1={toPitchY(s.y1)}
                      x2={toPitchX(s.x2)}
                      y2={toPitchY(s.y2)}
                      stroke={s.color}
                      strokeWidth="0.9"
                      markerEnd="url(#draw-arrowhead)"
                      pointerEvents="none"
                    />
                  );
                }
                return (
                  <text
                    key={s.id}
                    x={toPitchX(s.x)}
                    y={toPitchY(s.y)}
                    fill={s.color}
                    fontSize="2.6"
                    fontWeight="700"
                    pointerEvents="none"
                  >
                    {s.text}
                  </text>
                );
              })}
          </FootballPitch>
        </div>

        {/* Save & Saved Drawings List (per-user JSON) */}
        <div className="space-y-4 rounded-xl border border-border bg-surface p-4 lg:col-span-4">
          <div className="space-y-2 border-b border-border pb-4">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">Save Drawing (JSON)</h3>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Drawing title..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={shapes.length === 0 || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save to My Drawings</span>
            </button>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-[var(--color-text-muted)]">
              My Saved Drawings ({saved.length})
            </h4>
            {saved.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No saved drawings yet.</p>
            ) : (
              saved.map((ann) => (
                <div
                  key={ann.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => loadAnnotation(ann)}
                    className="truncate text-start font-medium text-[var(--color-text)] hover:text-accent"
                  >
                    {ann.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(ann.id)}
                    className="text-[var(--color-text-muted)] hover:text-red-500"
                    aria-label="Delete drawing"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
