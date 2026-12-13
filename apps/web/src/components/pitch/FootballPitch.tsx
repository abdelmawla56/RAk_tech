import React from 'react';

export const PITCH_WIDTH = 105;
export const PITCH_HEIGHT = 68;

/** Maps normalized 0..100 X coordinate to SVG 0..105 (always left-to-right attack). */
export function toPitchX(x: number): number {
  return (Math.max(0, Math.min(100, x)) / 100) * PITCH_WIDTH;
}

/** Maps normalized 0..100 Y coordinate to SVG 0..68. */
export function toPitchY(y: number): number {
  return (Math.max(0, Math.min(100, y)) / 100) * PITCH_HEIGHT;
}

interface FootballPitchProps {
  children?: React.ReactNode;
  showZone14?: boolean;
  showHalfSpaces?: boolean;
  halfPitchRight?: boolean;
  className?: string;
}

/**
 * Custom SVG football pitch component.
 * Always maintains Left-to-Right attack direction regardless of UI RTL/LTR mode.
 */
export function FootballPitch({
  children,
  showZone14 = false,
  showHalfSpaces = false,
  halfPitchRight = false,
  className = '',
}: FootballPitchProps) {
  const viewBox = halfPitchRight ? '50 -2 57 72' : '-2 -2 109 72';

  return (
    <div dir="ltr" className={`pitch-ltr relative w-full select-none ${className}`}>
      <svg
        viewBox={viewBox}
        className="h-auto w-full rounded-xl border border-border bg-emerald-950/90 dark:bg-slate-900"
        role="img"
        aria-label="Football tactical pitch (left-to-right attack)"
      >
        {/* Subtle mowing stripes */}
        <defs>
          <pattern id="pitch-stripes" width="10.5" height="68" patternUnits="userSpaceOnUse">
            <rect width="5.25" height="68" fill="#065f46" fillOpacity="0.22" />
            <rect x="5.25" width="5.25" height="68" fill="#047857" fillOpacity="0.14" />
          </pattern>
        </defs>
        <rect x="0" y="0" width={PITCH_WIDTH} height={PITCH_HEIGHT} fill="url(#pitch-stripes)" />

        {/* Optional Half-Spaces highlight */}
        {showHalfSpaces && (
          <g>
            <rect
              x={toPitchX(50)}
              y={toPitchY(18)}
              width={toPitchX(50)}
              height={toPitchY(15)}
              fill="var(--color-accent)"
              fillOpacity="0.12"
            />
            <rect
              x={toPitchX(50)}
              y={toPitchY(67)}
              width={toPitchX(50)}
              height={toPitchY(15)}
              fill="var(--color-accent)"
              fillOpacity="0.12"
            />
          </g>
        )}

        {/* Optional Zone 14 highlight */}
        {showZone14 && (
          <g>
            <rect
              x={toPitchX(66)}
              y={toPitchY(33)}
              width={toPitchX(17)}
              height={toPitchY(34)}
              fill="var(--color-accent)"
              fillOpacity="0.2"
              stroke="var(--color-accent)"
              strokeWidth="0.4"
              strokeDasharray="1.5 1.5"
            />
            <text
              x={toPitchX(74.5)}
              y={toPitchY(37)}
              textAnchor="middle"
              fill="#ffffff"
              fillOpacity="0.85"
              fontSize="2.3"
              fontWeight="600"
            >
              Zone 14
            </text>
          </g>
        )}

        {/* Pitch Markings */}
        <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="0.35" fill="none">
          {/* Outer boundary */}
          <rect x="0" y="0" width={PITCH_WIDTH} height={PITCH_HEIGHT} />
          {/* Halfway line & center circle */}
          <line x1="52.5" y1="0" x2="52.5" y2={PITCH_HEIGHT} />
          <circle cx="52.5" cy="34" r="9.15" />
          <circle cx="52.5" cy="34" r="0.45" fill="#ffffff" fillOpacity="0.6" />

          {/* Left Penalty & 6-yard box */}
          <rect x="0" y="13.84" width="16.5" height="40.32" />
          <rect x="0" y="24.84" width="5.5" height="18.32" />
          <circle cx="11" cy="34" r="0.35" fill="#ffffff" fillOpacity="0.6" />
          <path d="M 16.5 26.68 A 9.15 9.15 0 0 1 16.5 41.32" />

          {/* Right Penalty & 6-yard box (Attacking target) */}
          <rect x="88.5" y="13.84" width="16.5" height="40.32" />
          <rect x="99.5" y="24.84" width="5.5" height="18.32" />
          <circle cx="94" cy="34" r="0.35" fill="#ffffff" fillOpacity="0.6" />
          <path d="M 88.5 26.68 A 9.15 9.15 0 0 0 88.5 41.32" />

          {/* Goals */}
          <rect x="-1.5" y="30.34" width="1.5" height="7.32" strokeOpacity="0.7" />
          <rect x="105" y="30.34" width="1.5" height="7.32" strokeOpacity="0.7" />
        </g>

        {/* Subtle Left-to-Right Attack Indicator */}
        <g opacity="0.55">
          <line
            x1={halfPitchRight ? 54 : 42}
            y1="65.8"
            x2={halfPitchRight ? 66 : 62}
            y2="65.8"
            stroke="#ffffff"
            strokeWidth="0.35"
          />
          <polygon
            points={
              halfPitchRight
                ? '66,65.1 67.8,65.8 66,66.5'
                : '62,65.1 63.8,65.8 62,66.5'
            }
            fill="#ffffff"
          />
        </g>

        {/* Dynamic tactical layers */}
        {children}
      </svg>
    </div>
  );
}
