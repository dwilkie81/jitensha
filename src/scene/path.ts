import { getSmoothedGradeAtDistance } from '../data/routes';
import type { JapanRoute } from '../types/game';
import { clamp, mix, smoothstep } from './noise';
import type { Zone } from './stages';

const STEP = 2;
/** Road that exists before the start line and beyond the finish line (metres). */
const LEAD_IN = 300;
const RUN_OUT = 1700;
/** Real gradients look flat on a screen, so heights are exaggerated. Visual only. */
export const VERTICAL_SCALE = 1.5;

export interface PathPoint {
  x: number;
  y: number;
  z: number;
  /** Heading in radians, 0 = straight ahead (-z), positive = right */
  h: number;
}

/**
 * The road centreline in world space. The heading always stays within ±75° of
 * -z, so z falls steadily with distance. The terrain relies on that to look up
 * "which bit of road is beside this point" without the ground ever folding.
 */
export class RoutePath {
  readonly total: number;
  readonly start = -LEAD_IN;
  readonly end: number;
  private readonly n: number;
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly zs: Float64Array;
  private readonly hs: Float64Array;

  constructor(route: JapanRoute, zones: Zone[]) {
    this.total = route.totalDistanceMeters;
    this.end = this.total + RUN_OUT;
    this.n = Math.ceil((this.end - this.start) / STEP) + 1;
    this.xs = new Float64Array(this.n);
    this.ys = new Float64Array(this.n);
    this.zs = new Float64Array(this.n);
    this.hs = new Float64Array(this.n);

    const zoneAt = (s: number) => {
      const i = route.segments.findIndex((seg) => s < seg.endMeters);
      return zones[i === -1 ? zones.length - 1 : i];
    };

    let amp = zones[0].bend;
    let phase = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < this.n; i++) {
      const s = this.start + i * STEP;
      const zone = zoneAt(s);
      amp += (zone.bend - amp) * (STEP / 55);
      phase += (STEP / zone.wave) * Math.PI * 2;
      // Straight off the start line and a straight run-in, so the goal is always in sight
      const straight =
        smoothstep(20, 160, s) * (1 - smoothstep(this.total - 430, this.total - 260, s));
      const h =
        clamp(amp * (0.8 * Math.sin(phase) + 0.32 * Math.sin(phase * 0.43 + 1.7)), -1.28, 1.28) * straight;

      let grade = 0;
      if (s >= 0 && s <= this.total) grade = getSmoothedGradeAtDistance(route, s);
      else if (s > this.total) {
        const last = route.segments[route.segments.length - 1].gradePercent;
        grade = mix(last, 0, smoothstep(0, 80, s - this.total));
      }

      this.xs[i] = x;
      this.ys[i] = y;
      this.zs[i] = z;
      this.hs[i] = h;
      x += Math.sin(h) * STEP;
      z -= Math.cos(h) * STEP;
      y += (grade / 100) * VERTICAL_SCALE * STEP;
    }
  }

  at(s: number): PathPoint {
    const f = clamp((s - this.start) / STEP, 0, this.n - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    return {
      x: mix(this.xs[i], this.xs[i + 1], t),
      y: mix(this.ys[i], this.ys[i + 1], t),
      z: mix(this.zs[i], this.zs[i + 1], t),
      h: mix(this.hs[i], this.hs[i + 1], t),
    };
  }

  /** World position at a sideways offset from the centreline (positive = right). */
  offset(s: number, lat: number): PathPoint {
    const p = this.at(s);
    return { x: p.x + Math.cos(p.h) * lat, y: p.y, z: p.z + Math.sin(p.h) * lat, h: p.h };
  }

  /** Bend tightness in rad/m, positive = turning right. */
  curvature(s: number): number {
    return (this.at(s + 4).h - this.at(s - 4).h) / 8;
  }

  /** Distance along the road at which the centreline crosses this z. */
  sFromZ(z: number): number {
    let lo = 0;
    let hi = this.n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.zs[m] > z) lo = m;
      else hi = m;
    }
    const t = clamp((this.zs[lo] - z) / (this.zs[lo] - this.zs[hi]), 0, 1);
    return this.start + (lo + t) * STEP;
  }

  /** Approximate shortest distance to any nearby stretch of road. */
  clearance(x: number, z: number): number {
    const s0 = this.sFromZ(z);
    let best = Infinity;
    for (let s = s0 - 120; s <= s0 + 120; s += 4) {
      const i = clamp(Math.round((s - this.start) / STEP), 0, this.n - 1);
      const dx = x - this.xs[i];
      const dz = z - this.zs[i];
      best = Math.min(best, dx * dx + dz * dz);
    }
    return Math.sqrt(best);
  }
}
