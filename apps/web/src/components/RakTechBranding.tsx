import React from 'react';

export function RakTechLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="8" fill="#0F172A" />
        <path
          d="M11 26V10H19.5C23 10 25.2 11.9 25.2 15C25.2 17.4 23.8 19.1 21.5 19.7L25.8 26H21.4L17.6 20.2H14.8V26H11ZM14.8 17.1H19.1C20.6 17.1 21.4 16.3 21.4 15.1C21.4 13.8 20.6 13.1 19.1 13.1H14.8V17.1Z"
          fill="#14B8A6"
        />
      </svg>
      {!compact && (
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight text-[var(--color-text)]">
            RakTech <span className="text-[#0D9488]">Sports</span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Subtle RakTech "R" watermark (~8% opacity) rendered behind content.
 * Never intercepts pointer events or hurts readability.
 */
export function RakTechWatermark() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 240 240"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-[460px] w-[460px] opacity-[0.075] dark:opacity-[0.06]"
      >
        <path
          d="M52 204V36H138C174 36 196 56 196 88C196 112 181 130 158 136L202 204H156L118 144H90V204H52ZM90 112H134C150 112 158 103 158 90C158 76 150 68 134 68H90V112Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
