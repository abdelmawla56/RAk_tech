import React from 'react';
import { formatStatNumber, type PitchZoneCell } from '@raktech/shared';
import { FootballPitch, PITCH_HEIGHT, PITCH_WIDTH } from './FootballPitch';

interface Pitch18ZonesHeatmapProps {
  zones: ReadonlyArray<PitchZoneCell>;
  showNumbers?: boolean;
}

/**
 * Renders an 18-zone (6x3) tactical activity heatmap on the left-to-right FootballPitch.
 */
export function Pitch18ZonesHeatmap({ zones, showNumbers = true }: Pitch18ZonesHeatmapProps) {
  const maxCount = Math.max(1, ...zones.map((z) => z.count));
  const cellW = PITCH_WIDTH / 6;
  const cellH = PITCH_HEIGHT / 3;

  return (
    <FootballPitch>
      {zones.map((z) => {
        const x = z.col * cellW;
        const y = z.row * cellH;
        const intensity = z.count > 0 ? 0.14 + (z.count / maxCount) * 0.62 : 0;
        return (
          <g key={z.zoneNumber}>
            <rect
              x={x}
              y={y}
              width={cellW}
              height={cellH}
              fill="var(--color-accent)"
              fillOpacity={intensity}
              stroke="#ffffff"
              strokeOpacity="0.22"
              strokeWidth="0.25"
            />
            {showNumbers && (
              <>
                <text
                  x={x + cellW / 2}
                  y={y + cellH / 2 - 0.8}
                  textAnchor="middle"
                  fill="#ffffff"
                  fillOpacity={z.count > 0 ? 0.95 : 0.45}
                  fontSize="2.3"
                  fontWeight="700"
                >
                  {z.count > 0 ? `${formatStatNumber(z.pct, 0)}%` : '0%'}
                </text>
                <text
                  x={x + cellW / 2}
                  y={y + cellH / 2 + 2.5}
                  textAnchor="middle"
                  fill="#ffffff"
                  fillOpacity="0.65"
                  fontSize="1.6"
                >
                  Z{z.zoneNumber} ({z.count})
                </text>
              </>
            )}
          </g>
        );
      })}
    </FootballPitch>
  );
}
