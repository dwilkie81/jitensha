import React, { useMemo } from 'react';
import { getRouteElevationProfile } from '../data/routes';
import type { JapanRoute } from '../types/game';

interface ElevationMinimapProps {
  route: JapanRoute;
  distanceMeters: number;
  quizCheckpoints: number[];
  passedCheckpoints: number[];
  detourCheckpoints: number[];
}

export const ElevationMinimap: React.FC<ElevationMinimapProps> = ({
  route,
  distanceMeters,
  quizCheckpoints,
  passedCheckpoints,
  detourCheckpoints,
}) => {
  const profile = useMemo(() => getRouteElevationProfile(route), [route]);

  const width = 1600;
  const height = 84;
  const padX = 12;
  const padY = 12;

  const minElev = Math.min(...profile.map((p) => p.elevationMeters), 0);
  const maxElev = Math.max(...profile.map((p) => p.elevationMeters), 20);
  const elevRange = Math.max(10, maxElev - minElev);

  const toX = (dist: number) =>
    padX + (dist / route.totalDistanceMeters) * (width - padX * 2);
  const toY = (elev: number) =>
    height - padY - ((elev - minElev) / elevRange) * (height - padY * 2);

  const linePath = profile
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.distanceMeters).toFixed(1)} ${toY(p.elevationMeters).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${toX(route.totalDistanceMeters).toFixed(1)} ${height - padY} L ${toX(0).toFixed(1)} ${height - padY} Z`;

  // Interpolate rider elevation
  const clampedDist = Math.max(0, Math.min(route.totalDistanceMeters, distanceMeters));
  let riderElev = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    if (clampedDist >= a.distanceMeters && clampedDist <= b.distanceMeters) {
      const t = (clampedDist - a.distanceMeters) / Math.max(1, b.distanceMeters - a.distanceMeters);
      riderElev = a.elevationMeters + t * (b.elevationMeters - a.elevationMeters);
      break;
    }
  }

  const getElevAt = (dist: number) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const a = profile[i];
      const b = profile[i + 1];
      if (dist >= a.distanceMeters && dist <= b.distanceMeters) {
        const t = (dist - a.distanceMeters) / Math.max(1, b.distanceMeters - a.distanceMeters);
        return a.elevationMeters + t * (b.elevationMeters - a.elevationMeters);
      }
    }
    return 0;
  };

  return (
    <div className="w-full bg-slate-900/90 border border-slate-700/80 rounded-xl p-2">
      <div className="flex items-center justify-between text-xs text-slate-400 px-1 mb-1">
        <span>Route Elevation Profile</span>
        <span>
          {(clampedDist / 1000).toFixed(2)} / {(route.totalDistanceMeters / 1000).toFixed(1)} km
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-16 overflow-visible">
        <defs>
          <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={route.accentColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor={route.accentColor} stopOpacity="0.05" />
          </linearGradient>
        </defs>

        <path d={areaPath} fill="url(#elevFill)" />
        <path d={linePath} fill="none" stroke={route.accentColor} strokeWidth="2.5" />

        {/* Quiz Checkpoint Markers */}
        {quizCheckpoints.map((cp) => {
          const cx = toX(cp);
          const cy = toY(getElevAt(cp));
          const isPassed = passedCheckpoints.includes(cp);
          const isDetour = detourCheckpoints.includes(cp);
          const fill = isPassed ? '#22c55e' : isDetour ? '#f59e0b' : '#94a3b8';
          return (
            <circle
              key={cp}
              cx={cx}
              cy={cy}
              r={4}
              fill={fill}
              stroke="#0f172a"
              strokeWidth="1.5"
            />
          );
        })}

        {/* Finish flag */}
        <g transform={`translate(${toX(route.totalDistanceMeters)} ${toY(getElevAt(route.totalDistanceMeters))})`}>
          <line y2={-20} stroke="#f8fafc" strokeWidth="1.5" />
          <path d="M0 -20 L-13 -16 L0 -11 Z" fill="#ef4444" />
        </g>

        {/* Rider Position */}
        <circle
          cx={toX(clampedDist)}
          cy={toY(riderElev)}
          r={6}
          fill="#ffffff"
          stroke="#ef4444"
          strokeWidth="2.5"
        />
      </svg>
    </div>
  );
};
