import React, { useEffect, useRef, useState } from 'react';
import { RideScene, type RideFrame } from '../scene/RideScene';
import type { DetourState, GamePhase, JapanRoute } from '../types/game';

interface JapanRoadCanvasProps {
  route: JapanRoute;
  phase: GamePhase;
  distanceMeters: number;
  speedKmh: number;
  cadenceRpm: number;
  gradePercent: number;
  detour: DetourState;
  quizCheckpoints: number[];
}

/** First-person 3D view of the ride. The game state stays in React; the scene only draws it. */
export const JapanRoadCanvas: React.FC<JapanRoadCanvasProps> = ({
  route,
  phase,
  distanceMeters,
  speedKmh,
  cadenceRpm,
  gradePercent,
  detour,
  quizCheckpoints,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  const frameRef = useRef<{ frame: RideFrame; paused: boolean } | null>(null);

  useEffect(() => {
    frameRef.current = {
      frame: {
        distanceMeters,
        speedKmh,
        cadenceRpm,
        gradePercent,
        detour,
        moving: phase === 'riding',
        finished: phase === 'finished',
      },
      paused: phase === 'quiz',
    };
  }, [distanceMeters, speedKmh, cadenceRpm, gradePercent, detour, phase]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // A fresh canvas each time: a disposed WebGL context can't be reused
    const canvas = document.createElement('canvas');
    canvas.className = 'w-full h-full block';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `First-person view of the ${route.nameEn} ride`);
    host.appendChild(canvas);

    let scene: RideScene;
    try {
      scene = new RideScene(canvas, route, quizCheckpoints);
    } catch (err) {
      console.error('3D view unavailable', err);
      canvas.remove();
      setFailed(true);
      return;
    }

    // Resizing wipes the canvas, so only do it right before drawing or a blank frame shows
    let resized = true;
    const observer = new ResizeObserver(() => (resized = true));
    observer.observe(host);

    let animId = 0;
    let last = performance.now();
    const loop = (now: number) => {
      animId = requestAnimationFrame(loop);
      // The first timestamp can predate `last`
      const ms = Math.max(0, now - last);
      last = now;
      const state = frameRef.current;
      // The quiz covers the whole screen, so give the GPU a rest behind it
      if (!state || state.paused) return;
      if (resized) {
        resized = false;
        scene.resize(host.clientWidth, host.clientHeight);
      }
      scene.tune(ms);
      scene.frame(Math.min(0.1, ms / 1000), state.frame);
    };
    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      observer.disconnect();
      scene.dispose();
      canvas.remove();
    };
  }, [route, quizCheckpoints]);

  return (
    <div ref={hostRef} className="absolute inset-0">
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-slate-300">
          The 3D view needs WebGL, which this browser has turned off. Your ride, trainer and quizzes still work.
        </div>
      )}
    </div>
  );
};
