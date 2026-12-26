import * as THREE from 'three';
import type { Materials } from './materials';
import { fbm, makeRng, mix, smoothstep, type Rng } from './noise';
import type { RoutePath } from './path';
import type { Prop, PropName } from './props';
import type { Ground, Stage, Zone } from './stages';
import type { Terrain } from './terrain';

export const CHUNK = 100;
/** Name given to fine detail that is only worth drawing near the rider */
export const CLOSE_UP = 'close-up';
const ROW = 5;
const COLS = (() => {
  const half = [3, 6, 9, 12.5, 17, 23, 31, 42, 58, 82, 115, 160, 230, 330, 430, 560, 720];
  return [...half.map((v) => -v).reverse(), 0, ...half];
})();

const GROUND: Record<Ground, [string, string]> = {
  grass: ['#7f9c46', '#a0a254'],
  forest: ['#5f7038', '#75663f'],
  town: ['#a39c8c', '#8d9a62'],
  rock: ['#8d8a72', '#7d8a4c'],
  moss: ['#6d8a3a', '#84743f'],
  susuki: ['#c2a965', '#a99a55'],
};
const VERGE: Record<Ground, [string, string]> = {
  grass: ['#98915f', '#7f9c46'],
  forest: ['#7d7050', '#66753a'],
  town: ['#b9b4a9', '#a8a296'],
  rock: ['#928b7b', '#8a8763'],
  moss: ['#8d8266', '#6d8a3a'],
  susuki: ['#a59468', '#c2a965'],
};
const rgb = (table: Record<Ground, [string, string]>) =>
  Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v.map((c) => new THREE.Color(c))])) as Record<
    Ground,
    [THREE.Color, THREE.Color]
  >;
const groundRgb = rgb(GROUND);
const vergeRgb = rgb(VERGE);
const CLIFF = new THREE.Color('#867b69');
const SAND = new THREE.Color('#d8c79c');
const DECK = new THREE.Color('#aab2b6');
const WOOD = new THREE.Color('#80634a');

/** Growable triangle strip soup used for ribbons that follow the road. */
class Ribbon {
  pos: number[] = [];
  col: number[] = [];
  /** Vertical band at a fixed offset from the centreline */
  band(path: RoutePath, from: number, to: number, lat: number, y0: number, y1: number, c: THREE.Color, step = 5) {
    for (let s = from; s < to - 0.01; s += step) {
      const a = path.offset(s, lat);
      const b = path.offset(Math.min(to, s + step), lat);
      this.pos.push(a.x, a.y + y0, a.z, b.x, b.y + y0, b.z, b.x, b.y + y1, b.z);
      this.pos.push(a.x, a.y + y0, a.z, b.x, b.y + y1, b.z, a.x, a.y + y1, a.z);
      for (let i = 0; i < 6; i++) this.col.push(c.r, c.g, c.b);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}

interface Placed {
  m: THREE.Matrix4;
  tint: THREE.Color;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Builds 100 m slices of world: road, verges, ground, plants, houses, rails and wires. */
export class ChunkFactory {
  private readonly path: RoutePath;
  private readonly terrain: Terrain;
  private readonly stage: Stage;
  private readonly mats: Materials;
  private readonly props: Record<PropName, Prop>;
  private readonly quizCheckpoints: number[];

  constructor(
    path: RoutePath,
    terrain: Terrain,
    stage: Stage,
    mats: Materials,
    props: Record<PropName, Prop>,
    quizCheckpoints: number[]
  ) {
    this.path = path;
    this.terrain = terrain;
    this.stage = stage;
    this.mats = mats;
    this.props = props;
    this.quizCheckpoints = quizCheckpoints;
  }

  build(index: number): THREE.Group {
    const group = new THREE.Group();
    const from = index * CHUNK;
    group.add(this.ground(from), this.road(from), this.verges(from));
    const water = this.riverWater(from);
    if (water) group.add(water);

    const placed = new Map<PropName, Placed[]>();
    const rng = makeRng(index * 7919 + 13);
    this.scatter(from, rng, placed);
    this.furniture(from, rng, placed, group);
    for (const [name, list] of placed) this.instance(name, list, group);
    return group;
  }

  static dispose(group: THREE.Group) {
    group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
    });
  }

  private ground(from: number): THREE.Mesh {
    const { path, terrain } = this;
    const nc = COLS.length;
    const rows = CHUNK / ROW + 3; // one spare row at each end so normals match across chunks
    const pos = new Float32Array(rows * nc * 3);
    const col = new Float32Array(rows * nc * 3);
    for (let r = 0; r < rows; r++) {
      const p = path.at(from + (r - 1) * ROW);
      for (let c = 0; c < nc; c++) {
        const x = p.x + COLS[c];
        const i = (r * nc + c) * 3;
        pos[i] = x;
        pos[i + 1] = terrain.height(x, p.z);
        pos[i + 2] = p.z;
      }
    }
    const idx: number[] = [];
    const all: number[] = [];
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < nc - 1; c++) {
        const a = r * nc + c;
        const quad = [a, a + 1, a + nc, a + 1, a + nc + 1, a + nc];
        all.push(...quad);
        if (r > 0 && r < rows - 2) idx.push(...quad);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(all);
    g.computeVertexNormals();
    g.setIndex(idx);

    const nrm = g.attributes.normal;
    const out = new THREE.Color();
    const other = new THREE.Color();
    for (let r = 0; r < rows; r++) {
      const s = from + (r - 1) * ROW;
      const { a, b, t } = terrain.blend(s);
      const shore = terrain.shoreLevel(s);
      for (let c = 0; c < nc; c++) {
        const k = r * nc + c;
        const x = pos[k * 3];
        const y = pos[k * 3 + 1];
        const z = pos[k * 3 + 2];
        const n = smoothstep(-0.25, 0.3, fbm(x / 45, z / 45, 3));
        // Towns are paved only near the road
        const pick = (zn: Zone, target: THREE.Color) => {
          const [c0, c1] = groundRgb[zn.ground];
          const w = zn.ground === 'town' ? smoothstep(16, 40, Math.abs(COLS[c])) : n;
          return target.copy(c0).lerp(c1, w);
        };
        pick(a, out);
        if (t > 0) out.lerp(pick(b, other), t);
        out.lerp(CLIFF, 1 - smoothstep(0.62, 0.82, nrm.getY(k)));
        if (shore !== null) out.lerp(SAND, 0.85 * (1 - smoothstep(1.2, 3.2, y - shore)));
        col.set([out.r, out.g, out.b], k * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(g, this.mats.ground);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Mesh from a cross-section swept along the road. */
  private sweep(from: number, step: number, lats: number[], y: (s: number, i: number) => number) {
    const n = Math.round(CHUNK / step) + 1;
    const pos: number[] = [];
    const road: number[] = [];
    const idx: number[] = [];
    for (let r = 0; r < n; r++) {
      const s = from + r * step;
      const p = this.path.at(s);
      const cx = Math.cos(p.h);
      const sx = Math.sin(p.h);
      lats.forEach((lat, i) => {
        pos.push(p.x + cx * lat, p.y + y(s, i), p.z + sx * lat);
        road.push(lat, s);
      });
      if (r < n - 1)
        for (let i = 0; i < lats.length - 1; i++) {
          const a = r * lats.length + i;
          idx.push(a, a + 1, a + lats.length, a + 1, a + lats.length + 1, a + lats.length);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('road', new THREE.Float32BufferAttribute(road, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  private road(from: number): THREE.Mesh {
    const camber = [0, 0.05, 0.07, 0.05, 0];
    const mesh = new THREE.Mesh(this.sweep(from, 2.5, [-3.6, -1.8, 0, 1.8, 3.6], (_s, i) => camber[i]), this.mats.road);
    mesh.receiveShadow = true;
    return mesh;
  }

  private verges(from: number): THREE.Mesh {
    const lats = [-9.6, -6, -4.1, -3.55, 3.55, 4.1, 6, 9.6];
    const land = [-1.5, -0.14, -0.02, -0.02, -0.02, -0.02, -0.14, -1.5];
    const town = [-1.5, 0.14, 0.14, -0.05, -0.05, 0.14, 0.14, -1.5];
    const deckLat = [-4.7, -4.7, -4.5, -3.55, 3.55, 4.5, 4.7, 4.7];
    const deck = [-1.8, 0.12, 0.12, -0.02, -0.02, 0.12, 0.12, -1.8];
    const g = this.sweep(from, 2.5, lats, () => 0);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const n = lats.length;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const i = k % n;
      const s = from + Math.floor(k / n) * 2.5;
      const { a, b, t } = this.terrain.blend(s);
      const zn = t > 0.5 ? b : a;
      const br = this.terrain.bridgeAt(s, 1);
      const lat = br ? deckLat[i] : lats[i];
      const p = this.path.offset(s, lat);
      pos.setXYZ(k, p.x, p.y + (br ? deck[i] : zn.ground === 'town' ? town[i] : land[i]), p.z);
      const [near, far] = vergeRgb[zn.ground];
      if (br) c.copy(br.style === 'steel' ? DECK : WOOD);
      else c.copy(i === 0 || i === n - 1 ? far : near).lerp(far, i === 1 || i === n - 2 ? 0.6 : 0);
      col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, this.mats.ground);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Rivers: alongside the road, or crossing beneath a bridge. */
  private riverWater(from: number): THREE.Mesh | null {
    const { path, terrain } = this;
    const pos: number[] = [];
    const quad = (s0: number, s1: number, l0: number, l1: number, y0: number, y1: number) => {
      const a = path.at(s0);
      const b = path.at(s1);
      const ka = 1 / Math.cos(a.h);
      const kb = 1 / Math.cos(b.h);
      pos.push(a.x + l0 * ka, y0, a.z, a.x + l1 * ka, y0, a.z, b.x + l1 * kb, y1, b.z);
      pos.push(a.x + l0 * ka, y0, a.z, b.x + l1 * kb, y1, b.z, b.x + l0 * kb, y1, b.z);
    };
    for (let s = from; s < from + CHUNK; s += 10) {
      const { a, b } = terrain.blend(s + 5);
      if (a.right.river || b.right.river) quad(s, s + 10, 12, 76, path.at(s).y - 4, path.at(s + 10).y - 4);
      if (a.left.river || b.left.river) quad(s, s + 10, -76, -12, path.at(s).y - 4, path.at(s + 10).y - 4);
      const br = terrain.bridgeAt(s + 5, 45);
      if (br && br.floor !== 'sea') {
        const y = terrain.bridgeFloor(br) + 1.5;
        quad(s, s + 10, -420, 420, y, y);
      }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return new THREE.Mesh(g, this.mats.water);
  }

  private put(list: Map<PropName, Placed[]>, name: PropName, x: number, y: number, z: number, yaw: number, scale: number, rng: Rng) {
    const tints = this.props[name].tints;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(UP, yaw),
      new THREE.Vector3(scale, scale * (0.92 + rng() * 0.16), scale)
    );
    let arr = list.get(name);
    if (!arr) list.set(name, (arr = []));
    arr.push({ m, tint: tints[Math.floor(rng() * tints.length)] });
  }

  /** True where a landmark spans or crowds the road */
  private reserved(s: number, lat: number): boolean {
    const total = this.path.total;
    if (Math.abs(lat) < 9 && s > total - 170 && s < total + 50) return true;
    if (Math.abs(s - total) < 9 && Math.abs(lat) < 16) return true;
    return this.stage.landmarks.some(
      (l) =>
        l.lat === undefined &&
        l.type !== 'islands' &&
        l.type !== 'ropeway' &&
        s > l.at - 9 &&
        s < l.at + (l.length ?? 0) + 9 &&
        Math.abs(lat) < (l.type === 'toriiTunnel' ? 7 : 15)
    );
  }

  private scatter(from: number, rng: Rng, out: Map<PropName, Placed[]>) {
    const { path, terrain } = this;
    // Zones can change mid-chunk, so walk it in short slices
    for (let s0 = from; s0 < from + CHUNK; s0 += 20) {
      const { a, b, t } = terrain.blend(s0 + 10);
      const zn = rng() < t ? b : a;
      for (const item of zn.scatter) {
        const want = item.per100 / 5;
        const count = Math.floor(want) + (rng() < want % 1 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const s = s0 + rng() * 20;
          const sd = item.side ?? (rng() < 0.5 ? -1 : 1);
          // Bias towards the road, where it's seen best
          const lat = sd * mix(item.near, item.far, Math.pow(rng(), 1.5));
          if (terrain.bridgeAt(s, 12) || this.reserved(s, lat)) continue;
          const p = path.offset(s, lat);
          if (path.clearance(p.x, p.z) < item.near - 0.4) continue;
          if (terrain.nearPad(p.x, p.z, item.prop === 'grass' ? -2 : 2)) continue;
          const y = terrain.height(p.x, p.z);
          const shore = terrain.shoreLevel(s);
          if (shore !== null && y < shore + 1.2) continue;
          const side = lat < 0 ? zn.left : zn.right;
          if (side.river && Math.abs(lat) > 12.5 && Math.abs(lat) < 78) continue;
          const facing = item.prop === 'vending' || item.prop === 'house' || item.prop === 'bamboo';
          const yaw = facing ? -p.h - (sd * Math.PI) / 2 : rng() * Math.PI * 2;
          const [lo, hi] = item.scale ?? [1, 1];
          this.put(out, item.prop, p.x, y, p.z, yaw, mix(lo, hi, rng()), rng);
        }
      }
    }
  }

  private furniture(from: number, rng: Rng, out: Map<PropName, Placed[]>, group: THREE.Group) {
    const { path, terrain, stage } = this;
    const to = from + CHUNK;
    const every = (step: number, fn: (s: number) => void) => {
      for (let s = Math.ceil(from / step) * step; s < to; s += step) fn(s);
    };
    const zoneAt = (s: number) => stage.zones[terrain.zoneIndex(s)];
    const faceRoad = (h: number, sd: number) => -h - (sd * Math.PI) / 2;

    // Rows of houses and shops
    const seen = new Set<Zone>();
    for (const s of [from, from + CHUNK / 2, to - 1]) seen.add(zoneAt(s));
    for (const zn of seen)
      for (const row of zn.rows)
        for (const sd of row.side ? [row.side] : [-1, 1])
          every(row.spacing, (s) => {
            const lat = sd * row.lat;
            if (zoneAt(s) !== zn || terrain.bridgeAt(s, 16) || this.reserved(s, lat) || rng() < 0.1) return;
            const p = path.offset(s, lat);
            if (terrain.nearPad(p.x, p.z, 9) || path.clearance(p.x, p.z) < row.lat - 1.2) return;
            const shore = terrain.shoreLevel(s);
            if (shore !== null && terrain.height(p.x, p.z) < shore + 1) return;
            this.put(out, row.props[Math.floor(rng() * row.props.length)], p.x, p.y + 0.1, p.z, faceRoad(p.h, sd), 1, rng);
          });

    // Guard rails and bridge railings
    const rail = new Ribbon();
    const white = new THREE.Color('#e8ebeb');
    const steel = new THREE.Color('#d5dde0');
    const red = new THREE.Color('#c23a22');
    const timber = new THREE.Color('#8a6a4b');
    for (let s = from; s < to; s += 5) {
      const br = terrain.bridgeAt(s + 2.5);
      if (br) {
        const c = br.style === 'steel' ? steel : br.style === 'red' ? red : timber;
        const bands = br.style === 'steel' ? [[0.35, 0.42], [0.62, 0.69], [0.9, 0.97], [1.18, 1.3]] : [[0.45, 0.62], [0.95, 1.15]];
        for (const sd of [-1, 1]) for (const [y0, y1] of bands) rail.band(path, s, s + 5, sd * 4.6, y0, y1, c);
        continue;
      }
      const guard = zoneAt(s).guard;
      const sides = guard === 'both' ? [-1, 1] : guard === 'left' ? [-1] : guard === 'right' ? [1] : [];
      for (const sd of sides) {
        if (this.reserved(s + 2.5, sd * 4.4)) continue;
        rail.band(path, s, s + 5, sd * 4.3, 0.42, 0.56, white);
        rail.band(path, s, s + 5, sd * 4.34, 0.56, 0.62, steel);
        rail.band(path, s, s + 5, sd * 4.3, 0.62, 0.76, white);
        const p = path.offset(s, sd * 4.42);
        this.put(out, 'railPost', p.x, p.y, p.z, 0, 1, rng);
      }
    }
    if (rail.pos.length) {
      const mesh = new THREE.Mesh(rail.geometry(), this.mats.paint);
      mesh.castShadow = true;
      group.add(mesh);
    }
    every(2.5, (s) => {
      const br = terrain.bridgeAt(s);
      if (!br) return;
      const name = br.style === 'steel' ? 'bridgePost' : br.style === 'red' ? 'redPost' : 'woodPost';
      for (const sd of [-1, 1]) {
        const p = path.offset(s, sd * 4.6);
        this.put(out, name, p.x, p.y + 0.1, p.z, -p.h, 1, rng);
      }
    });
    every(50, (s) => {
      if (terrain.bridgeAt(s)?.style !== 'steel') return;
      const p = path.offset(s, 4.75);
      this.put(out, 'lamp', p.x, p.y, p.z, faceRoad(p.h, 1), 1, rng);
    });

    // Chevrons and mirrors on the outside of tight bends
    let tightest = 0;
    let tightestAt = 0;
    every(10, (s) => {
      const k = path.curvature(s);
      if (Math.abs(k) > Math.abs(tightest)) {
        tightest = k;
        tightestAt = s;
      }
      if (Math.abs(k) < 0.019 || terrain.bridgeAt(s, 5)) return;
      const sd = k > 0 ? -1 : 1;
      const p = path.offset(s, sd * 5.1);
      this.put(out, 'chevron', p.x, p.y, p.z, -p.h - sd * 0.5, 1, rng);
    });
    if (Math.abs(tightest) > 0.014 && !terrain.bridgeAt(tightestAt, 10)) {
      const sd = tightest > 0 ? -1 : 1;
      const p = path.offset(tightestAt + 5, sd * 5.4);
      this.put(out, 'mirror', p.x, p.y, p.z, -p.h - sd * 0.6, 1, rng);
    }

    // Utility poles with sagging wires
    const wires: number[] = [];
    const poleOk = (s: number) => !!zoneAt(s).poles && !terrain.bridgeAt(s, 8) && s > -LEAD && s < path.total + 400;
    every(CHUNK / 3, (s) => {
      if (!poleOk(s)) return;
      const p = path.offset(s, -5.7);
      this.put(out, 'pole', p.x, p.y, p.z, -p.h - Math.PI / 2, 1, rng);
      const s2 = s + CHUNK / 3;
      if (!poleOk(s2)) return;
      const q = path.offset(s2, -5.7);
      for (const [off, h] of [[-0.9, 8.55], [0, 8.55], [0.9, 8.55], [-0.6, 7.8], [0.6, 7.8], [0, 6.3]]) {
        const ox = Math.cos(p.h) * off;
        const oz = Math.sin(p.h) * off;
        for (let i = 0; i < 6; i++)
          for (const t of [i / 6, (i + 1) / 6]) {
            const sag = 4 * t * (1 - t) * 0.7;
            wires.push(mix(p.x, q.x, t) + ox, mix(p.y, q.y, t) + h - sag, mix(p.z, q.z, t) + oz);
          }
      }
    });
    if (wires.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
      group.add(new THREE.LineSegments(g, this.mats.wire));
    }

    // Festival banners mark each quiz checkpoint, and line the road into the finish
    const banner = (s: number, sd: number) => {
      const p = path.offset(s, sd * (terrain.bridgeAt(s, 3) ? 4.4 : 4.9));
      this.put(out, 'nobori', p.x, p.y, p.z, -p.h + (sd > 0 ? 0.2 : -0.2), 1, rng);
    };
    for (const cp of this.quizCheckpoints)
      for (const back of [0, 4, 8]) if (cp - back >= from && cp - back < to) for (const sd of [-1, 1]) banner(cp - back, sd);
    every(10, (s) => {
      if (s > path.total - 160 && s < path.total - 5 && Math.abs(s - path.total + 108) > 12) for (const sd of [-1, 1]) banner(s, sd);
    });
  }

  private instance(name: PropName, list: Placed[], group: THREE.Group) {
    const prop = this.props[name];
    const mesh = new THREE.InstancedMesh(prop.body, prop.sways ? this.mats.foliage : this.mats.solid, list.length);
    list.forEach((p, i) => {
      mesh.setMatrixAt(i, p.m);
      mesh.setColorAt(i, p.tint);
    });
    mesh.castShadow = prop.shadow;
    mesh.receiveShadow = true;
    if (name === 'grass' || name === 'susuki') mesh.name = CLOSE_UP;
    group.add(mesh);
    if (prop.glow) {
      const glow = new THREE.InstancedMesh(prop.glow, this.mats.glow, list.length);
      list.forEach((p, i) => glow.setMatrixAt(i, p.m));
      group.add(glow);
    }
  }
}

const LEAD = 200;
