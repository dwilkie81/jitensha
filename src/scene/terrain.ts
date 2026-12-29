import { fbm, clamp, mix, smoothstep } from './noise';
import type { RoutePath } from './path';
import type { Bridge, Side, Stage, Zone } from './stages';
import type { JapanRoute } from '../types/game';

interface Pad {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** Answers "how high is the ground here?" for any point beside the route. */
export class Terrain {
  readonly waterLevel: number | null;
  readonly path: RoutePath;
  private readonly stage: Stage;
  private readonly starts: number[];
  private readonly pads: Pad[] = [];
  private readonly bridgeFloors: number[];

  constructor(path: RoutePath, stage: Stage, route: JapanRoute) {
    this.path = path;
    this.stage = stage;
    this.starts = route.segments.map((s) => s.startMeters);
    this.waterLevel = stage.water ? path.at(stage.water.at).y - stage.water.depth : null;
    this.bridgeFloors = stage.bridges.map((b) =>
      b.floor === 'sea' ? (this.waterLevel ?? 0) - 10 : path.at((b.from + b.to) / 2).y - b.floor
    );
    for (const l of stage.landmarks) {
      if (!l.pad || l.lat === undefined) continue;
      const p = path.offset(l.at, l.lat);
      this.pads.push({ x: p.x, y: p.y + (l.up ?? 0), z: p.z, r: l.pad });
    }
  }

  zoneIndex(s: number): number {
    let i = this.starts.length - 1;
    while (i > 0 && s < this.starts[i]) i--;
    return i;
  }

  /** The zones either side of the nearest boundary and how far across it we are. */
  blend(s: number): { a: Zone; b: Zone; t: number } {
    const i = this.zoneIndex(s);
    const zones = this.stage.zones;
    const here = zones[i];
    const next = this.starts[i + 1];
    const HALF = 50;
    if (next !== undefined && s > next - HALF) return { a: here, b: zones[i + 1], t: smoothstep(next - HALF, next + HALF, s) };
    if (i > 0 && s < this.starts[i] + HALF)
      return { a: zones[i - 1], b: here, t: smoothstep(this.starts[i] - HALF, this.starts[i] + HALF, s) };
    return { a: here, b: here, t: 0 };
  }

  /** Water level if the sea or lake lies beside this stretch, otherwise null. */
  shoreLevel(s: number): number | null {
    const { a, b } = this.blend(s);
    const wet = [a.left, a.right, b.left, b.right].some((sd) => sd.water > 0);
    return wet || this.bridgeAt(s, 45)?.floor === 'sea' ? this.waterLevel : null;
  }

  bridgeAt(s: number, margin = 0): Bridge | null {
    return this.stage.bridges.find((b) => s > b.from - margin && s < b.to + margin) ?? null;
  }

  bridgeFloor(b: Bridge): number {
    return this.bridgeFloors[this.stage.bridges.indexOf(b)];
  }

  nearPad(x: number, z: number, extra = 0): boolean {
    return this.pads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + extra);
  }

  private sideHeight(sd: Side, ad: number, roadY: number): number {
    const [a, b, c] = sd.rise;
    let y: number;
    if (ad < 30) y = a * smoothstep(7, 30, ad);
    else if (ad < 120) y = mix(a, b, (ad - 30) / 90);
    else y = mix(b, c, smoothstep(120, 500, ad));
    y += roadY;
    if (sd.river > 0) {
      const carve = smoothstep(12, 22, ad) * (1 - smoothstep(58, 76, ad));
      y = mix(y, roadY - 6.5, carve * sd.river);
    }
    if (sd.water > 0 && this.waterLevel !== null) {
      const floor = this.waterLevel - 7;
      const run = Math.max(22, (roadY - this.waterLevel) * 1.1);
      y = mix(y, Math.min(y, floor), sd.water * smoothstep(sd.shore, sd.shore + run, ad));
    }
    return y;
  }

  height(x: number, z: number): number {
    const path = this.path;
    const s0 = path.sFromZ(z);
    const p0 = path.at(s0);
    const dx = x - p0.x;
    const far = Math.abs(dx);
    let s = s0;
    let lat = dx * Math.cos(p0.h);
    if (far < 60) {
      // Close to the road, find the truly nearest point on it
      let t = s0 + dx * Math.sin(p0.h) * 0.8;
      let q = path.at(t);
      for (let i = 0; i < 4; i++) {
        t += ((x - q.x) * Math.sin(q.h) - (z - q.z) * Math.cos(q.h)) * 0.85;
        q = path.at(t);
      }
      const w = 1 - smoothstep(20, 58, far);
      s = mix(s0, t, w);
      lat = mix(lat, (x - q.x) * Math.cos(q.h) + (z - q.z) * Math.sin(q.h), w);
    }

    const ad = Math.abs(lat);
    const roadY = path.at(s).y;
    const { a, b, t } = this.blend(s);
    const sa = lat < 0 ? a.left : a.right;
    let y = this.sideHeight(sa, ad, roadY);
    let rough = sa.rough;
    if (t > 0) {
      const sb = lat < 0 ? b.left : b.right;
      y = mix(y, this.sideHeight(sb, ad, roadY), t);
      rough = mix(rough, sb.rough, t);
    }
    y += fbm(x / 95, z / 95, 3) * rough * 2.2 * smoothstep(14, 130, ad);
    y += fbm(x / 17 + 50, z / 17, 2) * 0.9 * smoothstep(8, 22, ad);

    // Roll the outer edge of the world down out of sight
    y -= 150 * smoothstep(420, 720, far);

    for (const pad of this.pads) {
      const dz = z - pad.z;
      if (Math.abs(dz) > pad.r * 1.5) continue;
      const d = Math.hypot(x - pad.x, dz);
      if (d < pad.r * 1.5) y = mix(pad.y, y, smoothstep(pad.r, pad.r * 1.45, d));
    }

    // Keep the verge tucked under the road mesh
    y = mix(Math.min(y, roadY - 0.55), y, smoothstep(5, 9.5, ad));

    for (let i = 0; i < this.stage.bridges.length; i++) {
      const br = this.stage.bridges[i];
      if (s < br.from - 6 || s > br.to + 6) continue;
      const run = clamp((br.to - br.from) * 0.2, 14, 40);
      const w = smoothstep(br.from - 4, br.from + run, s) * (1 - smoothstep(br.to - run, br.to + 4, s));
      y = mix(y, Math.min(y, this.bridgeFloors[i]), w);
    }
    // Away from the road, hills slope down to the crossing instead of ending in a cliff
    for (let i = 0; i < this.stage.bridges.length; i++) {
      const br = this.stage.bridges[i];
      const out = Math.max(br.from - s, s - br.to, 0);
      if (out > 320) continue;
      const cap = this.bridgeFloors[i] + out * 0.55;
      if (y > cap) y = mix(y, cap, smoothstep(12, 60, ad));
    }
    return y;
  }
}
