import React, { useEffect, useRef } from 'react';
import type { DetourState, JapanRoute, RouteSegment } from '../types/game';

interface JapanRoadCanvasProps {
  route: JapanRoute;
  segment: RouteSegment;
  distanceMeters: number;
  speedKmh: number;
  cadenceRpm: number;
  gradePercent: number;
  detour: DetourState;
}

export const JapanRoadCanvas: React.FC<JapanRoadCanvasProps> = ({
  route,
  segment,
  distanceMeters,
  speedKmh,
  cadenceRpm,
  gradePercent,
  detour,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    distanceMeters,
    speedKmh,
    cadenceRpm,
    gradePercent,
    detour,
    route,
    segment,
    pedalPhase: 0,
    scrollOffset: 0,
  });

  useEffect(() => {
    stateRef.current.distanceMeters = distanceMeters;
    stateRef.current.speedKmh = speedKmh;
    stateRef.current.cadenceRpm = cadenceRpm;
    stateRef.current.gradePercent = gradePercent;
    stateRef.current.detour = detour;
    stateRef.current.route = route;
    stateRef.current.segment = segment;
  }, [distanceMeters, speedKmh, cadenceRpm, gradePercent, detour, route, segment]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = parent.clientWidth * dpr;
      canvas.height = parent.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) {
        animId = requestAnimationFrame(render);
        return;
      }

      // Advance animation phases
      const speedMs = s.speedKmh / 3.6;
      s.scrollOffset += speedMs * dt * 28;
      const effectiveCadence = s.cadenceRpm > 0 ? s.cadenceRpm : s.speedKmh > 1 ? 65 : 0;
      s.pedalPhase += (effectiveCadence / 60) * Math.PI * 2 * dt;

      // Horizon shifts slightly with grade
      const gradeShift = Math.max(-35, Math.min(35, s.gradePercent * 3));
      const horizonY = h * 0.52 - gradeShift;

      // 1. Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, s.route.skyTop);
      skyGrad.addColorStop(1, s.route.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY + 10);

      // Sun / Moon
      ctx.beginPath();
      ctx.arc(w * 0.82, horizonY * 0.35, 34, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 250, 220, 0.85)';
      ctx.fill();

      // 2. Distant Mountains / Mt. Fuji / Sea
      if (s.route.id === 'hakone') {
        // Mt. Fuji silhouette
        const fujiX = w * 0.55;
        const fujiW = 340;
        const fujiH = 145;
        ctx.beginPath();
        ctx.moveTo(fujiX - fujiW / 2, horizonY);
        ctx.lineTo(fujiX - 42, horizonY - fujiH);
        ctx.lineTo(fujiX + 42, horizonY - fujiH);
        ctx.lineTo(fujiX + fujiW / 2, horizonY);
        ctx.closePath();
        ctx.fillStyle = '#334155';
        ctx.fill();

        // Snow cap
        ctx.beginPath();
        ctx.moveTo(fujiX - 42, horizonY - fujiH);
        ctx.lineTo(fujiX + 42, horizonY - fujiH);
        ctx.lineTo(fujiX + 95, horizonY - fujiH + 46);
        ctx.lineTo(fujiX + 35, horizonY - fujiH + 34);
        ctx.lineTo(fujiX, horizonY - fujiH + 52);
        ctx.lineTo(fujiX - 38, horizonY - fujiH + 34);
        ctx.lineTo(fujiX - 95, horizonY - fujiH + 46);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
      } else if (s.route.id === 'shimanami') {
        // Seto Inland Sea water band
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, horizonY - 26, w, 30);
        // Distant islands
        ctx.fillStyle = '#1e40af';
        for (let i = 0; i < 4; i++) {
          const ix = ((i * 290 - s.scrollOffset * 0.04) % (w + 240) + (w + 240)) % (w + 240) - 120;
          ctx.beginPath();
          ctx.ellipse(ix, horizonY - 24, 95, 22, 0, Math.PI, 0);
          ctx.fill();
        }
      } else {
        // Kyoto rolling hills
        ctx.fillStyle = '#134e4a';
        for (let i = 0; i < 5; i++) {
          const hx = ((i * 260 - s.scrollOffset * 0.05) % (w + 260) + (w + 260)) % (w + 260) - 130;
          ctx.beginPath();
          ctx.ellipse(hx, horizonY, 150, 48, 0, Math.PI, 0);
          ctx.fill();
        }
      }

      // 3. Ground / Terrain
      const isDetour = s.detour.active;
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      if (isDetour) {
        groundGrad.addColorStop(0, '#78350f');
        groundGrad.addColorStop(1, '#451a03');
      } else {
        groundGrad.addColorStop(0, '#15803d');
        groundGrad.addColorStop(1, '#14532d');
      }
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // 4. Scenery Props (Bridge pylons, Torii, Bamboo, Trees)
      const propSpacing = 220;
      const numProps = Math.ceil(w / propSpacing) + 2;
      for (let i = 0; i < numProps; i++) {
        const px = ((i * propSpacing - s.scrollOffset * 0.45) % (w + propSpacing) + (w + propSpacing)) % (w + propSpacing) - 110;
        const py = horizonY + 8;

        if (s.segment.scenery === 'bamboo') {
          ctx.strokeStyle = '#65a30d';
          ctx.lineWidth = 4;
          for (let b = -1; b <= 1; b++) {
            ctx.beginPath();
            ctx.moveTo(px + b * 12, py);
            ctx.lineTo(px + b * 12 + 3, py - 95);
            ctx.stroke();
          }
        } else if (s.segment.scenery === 'shrine' && i % 2 === 0) {
          // Red Torii gate
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(px - 22, py - 58, 6, 58);
          ctx.fillRect(px + 16, py - 58, 6, 58);
          ctx.fillRect(px - 30, py - 62, 60, 7);
          ctx.fillRect(px - 25, py - 48, 50, 5);
        } else if (s.segment.scenery === 'bridge') {
          // Suspension bridge tower & cables
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py - 110);
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px, py - 105);
          ctx.lineTo(px - 110, py);
          ctx.moveTo(px, py - 105);
          ctx.lineTo(px + 110, py);
          ctx.stroke();
        } else {
          // Pine / Cedar tree
          ctx.fillStyle = '#166534';
          ctx.beginPath();
          ctx.moveTo(px, py - 64);
          ctx.lineTo(px - 20, py);
          ctx.lineTo(px + 20, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 5. Road Surface
      const roadTopY = horizonY + 18;
      const roadBottomY = h;
      const roadColor = isDetour ? '#92400e' : '#334155';
      ctx.fillStyle = roadColor;
      ctx.fillRect(0, roadTopY, w, roadBottomY - roadTopY);

      // Road edge / shoulder
      ctx.fillStyle = isDetour ? '#b45309' : '#cbd5e1';
      ctx.fillRect(0, roadTopY, w, 4);

      // Animated dashed center line (or gravel bumps on detour)
      const dashSpacing = 90;
      const dashCount = Math.ceil(w / dashSpacing) + 2;
      const roadMidY = roadTopY + (roadBottomY - roadTopY) * 0.48;

      if (isDetour) {
        ctx.fillStyle = '#d97706';
        for (let i = 0; i < dashCount * 2; i++) {
          const rx = ((i * 45 - s.scrollOffset * 1.1) % (w + 60) + (w + 60)) % (w + 60) - 30;
          const ry = roadTopY + 18 + ((i * 23) % Math.max(20, roadBottomY - roadTopY - 30));
          ctx.beginPath();
          ctx.arc(rx, ry, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#f8fafc';
        for (let i = 0; i < dashCount; i++) {
          const dx = ((i * dashSpacing - s.scrollOffset * 1.2) % (w + dashSpacing) + (w + dashSpacing)) % (w + dashSpacing) - 50;
          ctx.fillRect(dx, roadMidY - 2, 42, 4);
        }
      }

      // 6. Cyclist Sprite (positioned left-of-center)
      const bikeX = w * 0.28;
      const bumpY = isDetour && s.speedKmh > 1 ? Math.sin(now * 0.04) * 3 : 0;
      const bikeY = roadMidY + 14 + bumpY;
      drawCyclist(ctx, bikeX, bikeY, s.pedalPhase, s.route.accentColor, isDetour);

      // 7. Detour warning vignette
      if (isDetour) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, w - 10, h - 10);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block"
      aria-label="Cycling across Japan road view"
    />
  );
};

function drawCyclist(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pedalPhase: number,
  jerseyColor: string,
  isDetour: boolean
) {
  ctx.save();
  ctx.translate(x, y);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 42, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const wheelRadius = 18;
  const rearX = -24;
  const frontX = 24;
  const wheelY = -wheelRadius;

  // Wheels
  [rearX, frontX].forEach((wx) => {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, wheelY, wheelRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating spokes
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 4; s++) {
      const a = pedalPhase * 1.4 + (s * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(a) * wheelRadius, wheelY + Math.sin(a) * wheelRadius);
      ctx.lineTo(wx - Math.cos(a) * wheelRadius, wheelY - Math.sin(a) * wheelRadius);
      ctx.stroke();
    }
  });

  // Frame
  const bbX = -2;
  const bbY = wheelY + 2;
  const seatX = -12;
  const seatY = wheelY - 26;
  const headX = 16;
  const headY = wheelY - 24;

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rearX, wheelY);
  ctx.lineTo(bbX, bbY);
  ctx.lineTo(seatX, seatY);
  ctx.closePath();
  ctx.moveTo(bbX, bbY);
  ctx.lineTo(headX, headY);
  ctx.lineTo(seatX, seatY);
  ctx.moveTo(headX, headY);
  ctx.lineTo(frontX, wheelY);
  ctx.stroke();

  // Handlebars
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(headX, headY);
  ctx.lineTo(headX + 6, headY - 6);
  ctx.lineTo(headX + 10, headY - 3);
  ctx.stroke();

  // Rider leg (animated)
  const crankX = bbX + Math.cos(pedalPhase) * 9;
  const crankY = bbY + Math.sin(pedalPhase) * 9;
  const hipX = seatX - 2;
  const hipY = seatY - 4;
  const kneeX = (hipX + crankX) / 2 + 5;
  const kneeY = (hipY + crankY) / 2 - 4;

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(crankX, crankY);
  ctx.stroke();

  // Rider torso
  const shoulderX = hipX + 16;
  const shoulderY = hipY - 18;
  ctx.strokeStyle = jerseyColor;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(shoulderX, shoulderY);
  ctx.stroke();

  // Arm
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.lineTo(headX + 7, headY - 5);
  ctx.stroke();

  // Head + Helmet
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(shoulderX + 4, shoulderY - 8, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isDetour ? '#f59e0b' : '#ef4444';
  ctx.beginPath();
  ctx.arc(shoulderX + 4, shoulderY - 10, 7, Math.PI, 0);
  ctx.fill();

  ctx.restore();
}
