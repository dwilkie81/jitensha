import React from 'react';
import { splitLandmark } from '../utils/landmarks';

/** Announces a landmark as you reach it, then fades. Remount (via `key`) to replay. */
export const LandmarkToast: React.FC<{ name: string }> = ({ name }) => {
  const { en, jp } = splitLandmark(name);
  return (
    <div className="absolute top-[17%] left-1/2 z-10 pointer-events-none text-center animate-landmark" lang="ja">
      <div className="text-4xl sm:text-5xl lg:text-6xl font-black text-white text-shadow-scene whitespace-nowrap">
        {jp || en}
      </div>
      {jp && (
        <div lang="en" className="mt-2 text-lg sm:text-2xl font-semibold text-white text-shadow-scene">
          {en}
        </div>
      )}
    </div>
  );
};

const RUN_IN_METERS = 500;

/** Counts down the last 500 m so there's something to sprint for. */
export const FinishCountdown: React.FC<{ remainingMeters: number }> = ({ remainingMeters }) => {
  if (remainingMeters > RUN_IN_METERS || remainingMeters <= 0) return null;
  const sprint = remainingMeters <= 200;
  return (
    <div
      className={`absolute top-24 right-3 z-10 pointer-events-none rounded-xl px-5 py-3 text-right text-white ${
        sprint ? 'bg-rose-600/90' : 'bg-slate-950/75'
      }`}
    >
      <div className="text-base sm:text-lg font-bold" lang="ja">
        {sprint ? 'ラストスパート！' : 'ゴールまで'}
      </div>
      <div className="text-4xl sm:text-5xl font-black tabular-nums leading-tight">{Math.ceil(remainingMeters)} m</div>
      <div className="mt-2 h-2 w-44 rounded-full bg-white/25 overflow-hidden">
        <div className="h-full bg-white" style={{ width: `${100 - (remainingMeters / RUN_IN_METERS) * 100}%` }} />
      </div>
    </div>
  );
};
