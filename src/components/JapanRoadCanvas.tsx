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
    zScroll: 0,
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

      const speedMs = s.speedKmh / 3.6;
      // Calibrated calmer cycling pace into the screen
      s.zScroll += speedMs * dt * 0.085;
      const effectiveCadence = s.cadenceRpm > 0 ? s.cadenceRpm : s.speedKmh > 1 ? 65 : 0;
      s.pedalPhase += (effectiveCadence / 60) * Math.PI * 2 * dt;

      // Horizon shifts with road grade
      const gradeOffset = Math.max(-45, Math.min(45, s.gradePercent * 3.8));
      const horizonY = h * 0.44 - gradeOffset;
      // Vanish point shifted right so the left lane sits at screen center
      const vanishX = w * 0.5 + w * 0.13;

      // 1. Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 10);
      skyGrad.addColorStop(0, s.route.skyTop);
      skyGrad.addColorStop(1, s.route.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY + 10);

      // Sun
      ctx.beginPath();
      ctx.arc(w * 0.78, Math.max(42, horizonY * 0.35), 32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 250, 220, 0.85)';
      ctx.fill();

      // 2. Distant Horizon Landmark
      if (s.route.id === 'hakone') {
        const fujiW = Math.min(420, w * 0.46);
        const fujiH = 135;
        ctx.beginPath();
        ctx.moveTo(vanishX - fujiW / 2, horizonY);
        ctx.lineTo(vanishX - 42, horizonY - fujiH);
        ctx.lineTo(vanishX + 42, horizonY - fujiH);
        ctx.lineTo(vanishX + fujiW / 2, horizonY);
        ctx.closePath();
        ctx.fillStyle = '#334155';
        ctx.fill();

        // Snow cap
        ctx.beginPath();
        ctx.moveTo(vanishX - 42, horizonY - fujiH);
        ctx.lineTo(vanishX + 42, horizonY - fujiH);
        ctx.lineTo(vanishX + 95, horizonY - fujiH + 46);
        ctx.lineTo(vanishX + 35, horizonY - fujiH + 34);
        ctx.lineTo(vanishX, horizonY - fujiH + 52);
        ctx.lineTo(vanishX - 38, horizonY - fujiH + 34);
        ctx.lineTo(vanishX - 95, horizonY - fujiH + 46);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
      } else if (s.route.id === 'shimanami') {
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(0, horizonY - 24, w, 26);
        ctx.fillStyle = '#1e3a8a';
        ctx.beginPath();
        ctx.ellipse(w * 0.22, horizonY - 22, 110, 24, 0, Math.PI, 0);
        ctx.ellipse(w * 0.8, horizonY - 22, 130, 28, 0, Math.PI, 0);
        ctx.fill();
      } else {
        ctx.fillStyle = '#134e4a';
        ctx.beginPath();
        ctx.ellipse(w * 0.25, horizonY, 170, 52, 0, Math.PI, 0);
        ctx.ellipse(w * 0.76, horizonY, 190, 58, 0, Math.PI, 0);
        ctx.fill();
      }

      // 3. Perspective Ground & Road Stripes
      const isDetour = s.detour.active;
      const roadHeight = h - horizonY;
      const slices = 44;

      for (let i = 0; i < slices; i++) {
        const t0 = i / slices;
        const t1 = (i + 1) / slices;
        const p0 = Math.pow(t0, 2.1);
        const p1 = Math.pow(t1, 2.1);

        const y0 = horizonY + p0 * roadHeight;
        const y1 = horizonY + p1 * roadHeight;

        const z = 1 / Math.max(0.03, t0 + 0.04);
        const band = Math.floor(z * 0.55 + s.zScroll * 5.2) % 2 === 0;

        // Ground on both sides
        ctx.fillStyle = isDetour
          ? band
            ? '#78350f'
            : '#6b2f0d'
          : band
          ? '#15803d'
          : '#166534';
        ctx.fillRect(0, y0, w, y1 - y0 + 1);

        // Road trapezoid slice
        const halfRoadTop = 10 + p0 * (w * 0.44);
        const halfRoadBot = 10 + p1 * (w * 0.44);

        ctx.fillStyle = isDetour
          ? band
            ? '#92400e'
            : '#854d0e'
          : band
          ? '#334155'
          : '#2b3648';

        ctx.beginPath();
        ctx.moveTo(vanishX - halfRoadTop, y0);
        ctx.lineTo(vanishX + halfRoadTop, y0);
        ctx.lineTo(vanishX + halfRoadBot, y1 + 1);
        ctx.lineTo(vanishX - halfRoadBot, y1 + 1);
        ctx.closePath();
        ctx.fill();

        // Road edge shoulders
        const edgeW0 = Math.max(1.5, p0 * 10);
        const edgeW1 = Math.max(1.5, p1 * 10);
        ctx.fillStyle = isDetour ? '#d97706' : '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(vanishX - halfRoadTop, y0);
        ctx.lineTo(vanishX - halfRoadTop + edgeW0, y0);
        ctx.lineTo(vanishX - halfRoadBot + edgeW1, y1 + 1);
        ctx.lineTo(vanishX - halfRoadBot, y1 + 1);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(vanishX + halfRoadTop - edgeW0, y0);
        ctx.lineTo(vanishX + halfRoadTop, y0);
        ctx.lineTo(vanishX + halfRoadBot, y1 + 1);
        ctx.lineTo(vanishX + halfRoadBot - edgeW1, y1 + 1);
        ctx.closePath();
        ctx.fill();

        // Center dashed line
        if (!isDetour && band) {
          const dashW0 = Math.max(1, p0 * 6);
          const dashW1 = Math.max(1, p1 * 6);
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.moveTo(vanishX - dashW0, y0);
          ctx.lineTo(vanishX + dashW0, y0);
          ctx.lineTo(vanishX + dashW1, y1 + 1);
          ctx.lineTo(vanishX - dashW1, y1 + 1);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 4. Perspective Roadside Props (varied Japanese landmarks & nature)
      const propCount = 12;
      const propItems: Array<{ depth: number; id: number }> = [];
      for (let i = 0; i < propCount; i++) {
        const raw = i / propCount + s.zScroll * 0.55;
        const d = ((raw % 1) + 1) % 1;
        const cycle = Math.floor(raw);
        const stableId = Math.abs(i + cycle * propCount);
        propItems.push({ depth: d, id: stableId });
      }
      propItems.sort((a, b) => a.depth - b.depth);

      for (const item of propItems) {
        const p = Math.pow(item.depth, 2.1);
        const py = horizonY + p * roadHeight;
        const scale = 0.14 + p * 1.45;
        const roadHalf = 10 + p * (w * 0.44);
        const offsetOut = 30 * scale;

        drawSideProp(ctx, vanishX - roadHalf - offsetOut, py, scale, s.segment.scenery, item.id, true);
        drawSideProp(ctx, vanishX + roadHalf + offsetOut, py, scale, s.segment.scenery, item.id + 1, false);
      }

      // 5. Mountain Bike First-Person Cockpit at Bottom-Center
      const swayX = s.speedKmh > 1 ? Math.sin(s.pedalPhase) * 4 : 0;
      const bumpY = isDetour && s.speedKmh > 1 ? Math.sin(now * 0.045) * 4 : Math.sin(s.pedalPhase * 2) * 1.4;
      drawMtbCockpit(ctx, w, h, swayX, bumpY, s.route.accentColor, isDetour);

      // 6. Detour warning vignette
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
      aria-label="First-person mountain bike view across Japan"
    />
  );
};

function drawSideProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  scenery: RouteSegment['scenery'],
  id: number,
  isLeft: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const variant = id % 5;

  if (scenery === 'bridge') {
    if (variant === 0) {
      // Suspension bridge tower & cables
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-6, -120, 12, 120);
      ctx.fillRect(-16, -95, 32, 8);
      ctx.strokeStyle = 'rgba(226,232,240,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -115);
      ctx.lineTo(isLeft ? 38 : -38, 0);
      ctx.stroke();
    } else if (variant === 2) {
      // Bridge lamppost
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -80);
      ctx.lineTo(isLeft ? 16 : -16, -80);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(isLeft ? 16 : -16, -77, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Guardrail post
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-3, -24, 6, 24);
    }
    ctx.restore();
    return;
  }

  // Mix in Japanese roadside landmarks across routes
  if (variant === 1 && (scenery === 'town' || scenery === 'coast')) {
    // Japanese Vending Machine (自動販売機)
    ctx.fillStyle = id % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(-14, -52, 28, 52);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(-10, -45, 20, 22);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-10, -16, 20, 5);
  } else if (variant === 2 && scenery === 'shrine') {
    // Red Torii Pillar + Stone Lantern
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-7, -92, 14, 92);
    ctx.fillRect(-18, -98, 36, 10);
  } else if (variant === 3 && (scenery === 'shrine' || scenery === 'town')) {
    // Stone Lantern (石灯籠)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-5, -36, 10, 36);
    ctx.fillRect(-10, -50, 20, 14);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-4, -46, 8, 6);
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-14, -50);
    ctx.lineTo(0, -62);
    ctx.lineTo(14, -50);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 4) {
    // Japanese Blue Road Sign or Sakura Tree
    if (scenery === 'town' || scenery === 'coast') {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-2, -62, 4, 62);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-16, -78, 32, 20);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-14, -76, 28, 16);
    } else {
      // Sakura (Cherry Blossom) tree
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-5, -36, 10, 36);
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(0, -56, 26, 0, Math.PI * 2);
      ctx.arc(-16, -44, 18, 0, Math.PI * 2);
      ctx.arc(16, -44, 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (scenery === 'bamboo') {
    // Bamboo cluster
    ctx.strokeStyle = '#65a30d';
    ctx.lineWidth = 5;
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(b * 10, 0);
      ctx.lineTo(b * 10 + (isLeft ? -4 : 4), -125);
      ctx.stroke();
    }
  } else if (scenery === 'town') {
    // Machiya wooden townhouse facade
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-22, -64, 44, 64);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-26, -64);
    ctx.lineTo(0, -82);
    ctx.lineTo(26, -64);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-12, -46, 10, 14);
    ctx.fillRect(4, -46, 10, 14);
  } else {
    // Cedar / Pine tree
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-4, -20, 8, 20);
    ctx.fillStyle = '#14532d';
    ctx.beginPath();
    ctx.moveTo(0, -100);
    ctx.lineTo(-28, -16);
    ctx.lineTo(28, -16);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawMtbCockpit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  swayX: number,
  bumpY: number,
  accentColor: string,
  isDetour: boolean
) {
  ctx.save();
  // Cockpit centered on screen (left lane is at screen center due to vanishX offset)
  const cx = w * 0.5 + swayX;
  const baseY = h + bumpY;

  // Knobby wide MTB front tire peeking at bottom center
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 2, 26, 48, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Tire tread knobs
  ctx.fillStyle = '#475569';
  for (let k = -2; k <= 2; k++) {
    ctx.fillRect(cx + k * 8 - 2, baseY - 46 + Math.abs(k) * 4, 4, 6);
  }

  // Wide MTB Riser Handlebar
  const barY = baseY - 56;
  const barHalf = Math.min(260, w * 0.3);

  // Main alloy bar (slight rise from stem to grips)
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - barHalf, barY - 12);
  ctx.lineTo(cx - barHalf * 0.32, barY - 8);
  ctx.lineTo(cx - 24, barY);
  ctx.lineTo(cx + 24, barY);
  ctx.lineTo(cx + barHalf * 0.32, barY - 8);
  ctx.lineTo(cx + barHalf, barY - 12);
  ctx.stroke();

  // Thick textured MTB grips on both ends
  const gripLen = barHalf * 0.34;
  ctx.strokeStyle = isDetour ? '#f59e0b' : accentColor;
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(cx - barHalf, barY - 12);
  ctx.lineTo(cx - barHalf + gripLen, barY - 10);
  ctx.moveTo(cx + barHalf, barY - 12);
  ctx.lineTo(cx + barHalf - gripLen, barY - 10);
  ctx.stroke();

  // Lock-on grip collars
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(cx - barHalf + gripLen - 4, barY - 21, 5, 22);
  ctx.fillRect(cx + barHalf - gripLen - 1, barY - 21, 5, 22);

  // Hydraulic brake levers angled inward
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - barHalf + gripLen + 14, barY - 8);
  ctx.lineTo(cx - barHalf + gripLen + 44, barY + 12);
  ctx.moveTo(cx + barHalf - gripLen - 14, barY - 8);
  ctx.lineTo(cx + barHalf - gripLen - 44, barY + 12);
  ctx.stroke();

  // Thumb shifter pods (Zwift Click / gear triggers)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(cx - barHalf + gripLen + 6, barY - 20, 18, 16, 4);
  ctx.roundRect(cx + barHalf - gripLen - 24, barY - 20, 18, 16, 4);
  ctx.fill();

  // Chunky MTB Stem & Top Cap
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(cx - 14, barY - 10, 28, 46, 6);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, barY + 22, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
