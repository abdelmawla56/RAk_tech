import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Film, RotateCcw, SkipBack, SkipForward, X } from 'lucide-react';
import {
  calculateVideoTimestamp,
  formatStatNumber,
  type Match,
  type MatchEvent,
  type MatchVideo,
  type Player,
} from '@raktech/shared';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/apiClient';
import { LoadingState } from '../States';

interface VideoPlayerDrawerProps {
  open: boolean;
  onClose: () => void;
  match: Match;
  video: MatchVideo | null;
  event: MatchEvent | null;
  players: Player[];
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function VideoPlayerDrawer({
  open,
  onClose,
  match,
  video,
  event,
  players,
}: VideoPlayerDrawerProps) {
  const { accessToken, club, mode } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const defaultPadding = club?.config.defaults.videoSeekPaddingSec ?? 5;
  const [paddingSec, setPaddingSec] = useState<number>(defaultPadding);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);

  const signedUrlQuery = useQuery({
    queryKey: ['match-video-url', match.id],
    queryFn: () => apiClient.getMatchVideoUrl(accessToken!, match.id),
    enabled: Boolean(open && accessToken && video),
    staleTime: 60_000,
  });

  const targetSeconds = useMemo(() => {
    if (!video) return 0;
    if (!event) return Math.floor(video.firstHalfOffsetSec);
    return calculateVideoTimestamp({
      half: event.half,
      minute: event.minute,
      second: event.second,
      firstHalfOffsetSec: video.firstHalfOffsetSec,
      secondHalfOffsetSec: video.secondHalfOffsetSec,
      paddingSec,
    });
  }, [video, event, paddingSec]);

  const player = useMemo(
    () => (event?.playerId ? players.find((p) => p.id === event.playerId) ?? null : null),
    [event, players],
  );

  // Seek automatically when targetSeconds changes
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !open) return;
    setMediaWarning(null);
    if (el.readyState >= 1) {
      try {
        el.currentTime = targetSeconds;
      } catch {
        // Ignore seek before metadata ready
      }
    }
  }, [targetSeconds, open]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) el.playbackRate = playbackRate;
  }, [playbackRate]);

  const seekBy = (delta: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, el.currentTime + delta);
  };

  const reseekEvent = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = targetSeconds;
    void el.play().catch(() => {});
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs"
          />
          <motion.aside
            initial={{ x: 420 }}
            animate={{ x: 0 }}
            exit={{ x: 420 }}
            transition={{ duration: 0.24, ease: 'easeOut' }}
            className="fixed inset-y-0 end-0 z-50 flex w-full max-w-xl flex-col border-s border-border bg-surface shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <Film className="h-5 w-5 shrink-0 text-accent" />
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-[var(--color-text)]">
                    vs {match.opponentName} · {match.round}
                  </h2>
                  <p className="truncate text-xs text-[var(--color-text-muted)]">
                    {event
                      ? `${event.minute}'${String(event.second).padStart(2, '0')}" · ${
                          player?.fullName.replace(' (Demo)', '') ?? 'Event'
                        } (${event.type})`
                      : 'Full Match Video (Private Stream)'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-surface-muted"
                aria-label="Close video player"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {!video ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-[var(--color-text-muted)]">
                  No video linked to this match yet.
                </div>
              ) : signedUrlQuery.isLoading ? (
                <LoadingState message="Issuing short-lived signed stream URL..." />
              ) : signedUrlQuery.error || !signedUrlQuery.data ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  Unable to authorize video stream for this match.
                </div>
              ) : (
                <>
                  {/* Native HTML5 Video Player (authenticated via short-lived signed URL, HTTP 206 Range) */}
                  <div className="overflow-hidden rounded-xl border border-border bg-black">
                    <video
                      ref={videoRef}
                      src={signedUrlQuery.data.url}
                      controls
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = targetSeconds;
                          videoRef.current.playbackRate = playbackRate;
                        }
                      }}
                      onError={() => {
                        if (mode === 'mock') {
                          setMediaWarning(
                            'Mock mode is streaming a synthetic 10 MB Range buffer (HTTP 206 verified). Drop any local H.264 MP4 at apps/api/assets/sample-match.mp4 to watch live video playback locally.',
                          );
                        } else {
                          setMediaWarning('Video stream could not be decoded. Verify the Drive file is an H.264 MP4.');
                        }
                      }}
                      className="aspect-video w-full bg-black"
                    />
                  </div>

                  {mediaWarning && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/50 dark:text-amber-300">
                      {mediaWarning}
                    </div>
                  )}

                  {/* Seek & Playback Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => seekBy(-10)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted"
                      >
                        <SkipBack className="h-3.5 w-3.5" /> -10s
                      </button>
                      <button
                        type="button"
                        onClick={reseekEvent}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> {formatClock(targetSeconds)}
                      </button>
                      <button
                        type="button"
                        onClick={() => seekBy(10)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium hover:bg-surface-muted"
                      >
                        +10s <SkipForward className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {[0.5, 1, 1.5, 2].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setPlaybackRate(rate)}
                          className={[
                            'rounded-md px-2 py-1 text-xs font-semibold',
                            playbackRate === rate
                              ? 'bg-accent text-accent-foreground'
                              : 'border border-border bg-surface text-[var(--color-text-muted)]',
                          ].join(' ')}
                        >
                          {rate}×
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Configurable Pre-Event Padding & Offset Details */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-surface p-3.5">
                      <label className="block text-xs font-medium text-[var(--color-text-muted)]">
                        Pre-Event Seek Padding
                      </label>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[0, 3, 5, 10, 15].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setPaddingSec(sec)}
                            className={[
                              'rounded-md px-2.5 py-1 text-xs font-semibold',
                              paddingSec === sec
                                ? 'bg-accent text-accent-foreground'
                                : 'border border-border bg-surface-muted/40 text-[var(--color-text-muted)]',
                            ].join(' ')}
                          >
                            -{sec}s
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-surface p-3.5 text-xs">
                      <div className="font-medium text-[var(--color-text-muted)]">
                        Half Offsets & Target
                      </div>
                      <div className="mt-1.5 space-y-1 font-mono text-[var(--color-text)]">
                        <div>1H Offset: {formatClock(video.firstHalfOffsetSec)}</div>
                        <div>2H Offset: {formatClock(video.secondHalfOffsetSec)}</div>
                        <div>
                          Seek Target: <strong>{formatClock(targetSeconds)}</strong> (
                          {formatStatNumber(targetSeconds)}s)
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
