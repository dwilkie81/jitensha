import * as THREE from 'three';
import { Builder } from './builder';
import type { Materials } from './materials';
import { fbm, makeRng, smoothstep } from './noise';
import type { RoutePath } from './path';
import type { Prop, PropName } from './props';
import type { LandmarkSpec } from './stages';
import type { Terrain } from './terrain';
import { CELL, makeTextTexture, type TextStyle } from './textures';

export type LandmarkType =
  | 'castle'
  | 'pagoda'
  | 'temple'
  | 'sanmon'
  | 'phoenix'
  | 'ryokan'
  | 'teahouse'
  | 'torii'
  | 'toriiTunnel'
  | 'waterTorii'
  | 'suspension'
  | 'cablestay'
  | 'ferry'
  | 'pirateShip'
  | 'lighthouse'
  | 'lemon'
  | 'islands'
  | 'steam'
  | 'summit'
  | 'ropeway';

export interface LandmarkContext {
  path: RoutePath;
  terrain: Terrain;
  mats: Materials;
  props: Record<PropName, Prop>;
}

export interface Landmark {
  group: THREE.Group;
  update?: (time: number, dt: number) => void;
}

const VERMILION = '#d23f1f';
const TIMBER = '#5e4030';
const ROOF = '#59626c';
const PLASTER = '#f3efe4';
const STONE = '#9d988c';

function meshes(b: Builder, mats: Materials): THREE.Group {
  const g = new THREE.Group();
  const { body, glow } = b.build();
  const m = new THREE.Mesh(body, mats.solid);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  if (glow) g.add(new THREE.Mesh(glow, mats.glow));
  return g;
}

export function sign(text: string, w: number, h: number, style: TextStyle, lit = false): THREE.Mesh {
  const px = 512 / Math.max(w, h);
  const map = makeTextTexture(text, Math.round(w * px), Math.round(h * px), style);
  const mat = lit ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshLambertMaterial({ map });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

/** Tiered tower shared by the castle keep. */
function castle(b: Builder) {
  b.add(new THREE.CylinderGeometry(15, 20, 12, 4, 1), STONE, { at: [0, 0, 0], rot: [0, Math.PI / 4, 0], cell: CELL.stone });
  let y = 6;
  let w = 19;
  let d = 16;
  for (let i = 0; i < 4; i++) {
    const h = 4.6 - i * 0.3;
    b.block(w, h, d, [0, y, 0], PLASTER, CELL.plaster);
    b.block(w + 0.1, h * 0.3, d + 0.1, [0, y, 0], '#3b3633', CELL.planks);
    for (let k = 0; k < 5 - i; k++) {
      const x = (k - (4 - i) / 2) * 3.2;
      for (const s of [1, -1]) b.box(1.1, 1.3, 0.12, [x, y + h * 0.6, (s * d) / 2], '#2e2b2a', CELL.lattice);
    }
    b.roof(w + 5, d + 5, 2.7, i === 3 ? 7 : w * 0.72, [0, y + h, 0], ROOF, 0.8);
    if (i < 3) b.gable(6 - i, 4, 1.9, [0, y + h + 0.6, d / 2 + 0.4], ROOF, PLASTER);
    y += h + 1.5;
    w -= 3.6;
    d -= 3.2;
  }
  for (const s of [1, -1]) b.bar([s * 3.5, y + 1.2, 0], [s * 3.9, y + 2.7, 0], 0.2, '#e8b93c');
  // Outer wall and corner turret
  b.block(44, 2.6, 1, [0, 0, 24], PLASTER, CELL.plaster).roof(45, 2.4, 0.8, 43, [0, 2.6, 24], ROOF, 0.05);
  b.block(7, 6, 7, [20, 0, 22], PLASTER, CELL.plaster).roof(10, 10, 2.6, 3, [20, 6, 22], ROOF, 0.5);
}

function pagoda(b: Builder) {
  b.block(11, 1.4, 11, [0, -0.6, 0], STONE, CELL.stone);
  let y = 0.8;
  for (let i = 0; i < 5; i++) {
    const w = 6.6 - i * 0.62;
    b.block(w, 2.9, w, [0, y, 0], '#8e3b26', CELL.planks);
    for (const r of [0, 1, 2, 3]) {
      const a = (r * Math.PI) / 2;
      const o = w / 2 + 0.03;
      b.box(w * 0.36, 1.7, 0.1, [Math.sin(a) * o, y + 1.2, Math.cos(a) * o], '#4a2c1e', CELL.lattice, [0, a, 0]);
      for (const k of [-0.34, 0.34])
        b.box(w * 0.17, 1.2, 0.08, [Math.sin(a) * o + Math.cos(a) * k * w, y + 1.3, Math.cos(a) * o - Math.sin(a) * k * w], PLASTER, CELL.plaster, [0, a, 0]);
    }
    b.block(w + 1.5, 0.35, w + 1.5, [0, y + 2.65, 0], '#a84a30');
    b.roof(w + 5, w + 5, 1.7, 0, [0, y + 3, 0], ROOF, 0.6);
    b.block(w + 0.5, 0.5, w + 0.5, [0, y + 3.75, 0], '#a84a30', CELL.lattice);
    y += 4.1;
  }
  b.post(0.13, 0.05, 7, [0, y, 0], '#b28a3a');
  for (let i = 0; i < 9; i++) b.post(0.5 - i * 0.03, 0.5 - i * 0.03, 0.12, [0, y + 1.6 + i * 0.42, 0], '#b28a3a', undefined, 10);
}

/** Large temple hall on a tall timber stage, after Kiyomizu-dera. */
function temple(b: Builder) {
  for (let x = -12; x <= 12; x += 4) for (const z of [4, 8, 12]) b.block(0.6, 7, 0.6, [x, -6.4, z], '#7a5238', CELL.bark);
  for (const y of [-4, -2]) for (const z of [4, 8, 12]) b.box(25, 0.35, 0.3, [0, y, z], '#7a5238', CELL.planks);
  b.block(27, 0.5, 26, [0, 0.4, 1], '#95694a', CELL.planks);
  for (const s of [-1, 1]) b.box(0.12, 0.9, 13, [s * 13.2, 1.3, 7.3], '#7a5238', CELL.lattice);
  b.box(26.4, 0.9, 0.12, [0, 1.3, 13.8], '#7a5238', CELL.lattice);
  b.block(20, 5, 12, [0, 0.9, -3], '#7d4a32', CELL.planks);
  for (let x = -10; x <= 10; x += 4) b.post(0.32, 0.32, 5, [x, 0.9, 4.6], '#8b4a30');
  for (let x = -8; x <= 8; x += 4) {
    b.add(new THREE.BoxGeometry(2.8, 2.6, 0.05), '#ffc978', { at: [x, 2.7, 3.06], glow: true });
    b.box(3, 2.8, 0.06, [x, 2.7, 3.1], '#5a3826', CELL.lattice);
  }
  b.block(24, 0.6, 16, [0, 5.7, -1.6], '#8b4a30');
  b.roof(29, 23, 7.4, 13, [0, 6.2, -2], '#6e5a4b', 1.1);
}

/** Two-storey gate that the road runs through. */
function sanmon(b: Builder) {
  for (const x of [-9.5, -5.2, 5.2, 9.5]) for (const z of [-2.6, 2.6]) {
    b.block(1.4, 0.4, 1.4, [x, -0.3, z], STONE);
    b.post(0.45, 0.42, 7, [x, 0, z], '#7b4a33', CELL.bark, 10);
  }
  for (const s of [-1, 1]) {
    b.block(3.6, 6.4, 0.3, [s * 7.35, 0, 0], PLASTER, CELL.plaster);
    b.box(3.4, 3, 0.4, [s * 7.35, 2, 0], '#5b3a28', CELL.lattice);
  }
  b.box(22, 0.7, 6.4, [0, 6.8, 0], '#7b4a33', CELL.planks);
  b.roof(26, 11, 1.7, 20, [0, 7.2, 0], ROOF, 0.6);
  b.block(20.5, 3.4, 5.2, [0, 8.2, 0], '#8a5238', CELL.planks);
  for (let x = -8; x <= 8; x += 3.2) for (const s of [-1, 1]) b.box(2.2, 1.9, 0.1, [x, 10, s * 2.64], PLASTER, CELL.lattice);
  b.box(22.4, 0.25, 7, [0, 8.6, 0], '#7b4a33');
  b.roof(28, 13, 4.6, 15, [0, 11.6, 0], ROOF, 1);
}

function torii(b: Builder, w: number, h: number, color = VERMILION) {
  const r = h * 0.05;
  for (const s of [-1, 1]) {
    b.bar([s * (w / 2 + 0.25), -1, 0], [s * (w / 2 - h * 0.02), h, 0], r, color, 12);
    b.post(r * 1.5, r * 1.4, h * 0.09, [s * (w / 2 + 0.22), 0, 0], '#26221f', undefined, 12);
  }
  b.box(w + h * 0.24, h * 0.06, r * 1.3, [0, h * 0.78, 0], color).box(r * 1.5, h * 0.16, r * 1.2, [0, h * 0.89, 0], color);
  // Upswept lintel
  const n = 10;
  const full = w + h * 0.5;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * 2 - 1;
    const t1 = ((i + 1) / n) * 2 - 1;
    const y0 = h + Math.pow(Math.abs(t0), 2.6) * h * 0.07;
    const y1 = h + Math.pow(Math.abs(t1), 2.6) * h * 0.07;
    const len = Math.hypot((full / n), y1 - y0) + 0.03;
    const mid: [number, number, number] = [((t0 + t1) / 2) * (full / 2), (y0 + y1) / 2, 0];
    const a = Math.atan2(y1 - y0, full / n);
    b.box(len, h * 0.055, r * 1.9, mid, color, undefined, [0, 0, a]);
    b.box(len, h * 0.045, r * 2.6, [mid[0], mid[1] + h * 0.05, 0], '#2b2624', undefined, [0, 0, a]);
  }
}

function phoenix(b: Builder) {
  const hall = (x: number, z: number, w: number, d: number, y: number, h: number, roofH: number) => {
    for (let i = 0; i <= Math.round(w / 2.6); i++)
      for (const s of [-1, 1]) b.post(0.2, 0.2, h, [x - w / 2 + (i * w) / Math.round(w / 2.6), y, z + (s * d) / 2], VERMILION);
    b.block(w + 1, 0.4, d + 1, [x, y + h, z], VERMILION);
    b.roof(w + 5, d + 5, roofH, w * 0.6, [x, y + h + 0.3, z], ROOF, 0.9);
  };
  b.block(17, 1.2, 14, [0, -0.4, 0], STONE, CELL.stone).block(11, 4.4, 8, [0, 0.8, 0], PLASTER, CELL.plaster);
  b.block(3, 3.6, 0.2, [0, 0.8, 4.05], '#7a2d1a', CELL.lattice);
  hall(0, 0, 14, 11, 0.8, 4.4, 2.2);
  b.block(10, 2.8, 7, [0, 7.2, 0], PLASTER, CELL.lattice);
  b.roof(16, 13, 4, 7, [0, 10, 0], ROOF, 1.1);
  for (const s of [-1, 1]) {
    b.bar([s * 3.4, 14, 0], [s * 3.9, 15.4, 0], 0.16, '#e8b93c');
    b.block(18, 0.8, 5, [s * 17, -0.3, 0], STONE, CELL.stone);
    hall(s * 17, 0, 17, 3.6, 0.5, 5, 1.6);
    b.block(16, 0.25, 3.6, [s * 17, 3, 0], '#a9583a');
    hall(s * 27, 5, 3.6, 13, 0.5, 5, 1.6);
    b.block(3.6, 2, 3.6, [s * 26, 7, 0], PLASTER, CELL.lattice).roof(7.5, 7.5, 2.4, 0, [s * 26, 9, 0], ROOF, 0.6);
  }
}

function ryokan(b: Builder) {
  b.block(26, 3, 12, [0, -2.8, 0], STONE, CELL.stone);
  for (let i = 0; i < 3; i++) {
    const w = 24 - i * 5;
    const y = 0.2 + i * 3.5;
    b.block(w, 3.2, 10 - i, [0, y, 0], i % 2 ? '#e8dcc4' : '#7a5339', i % 2 ? CELL.plaster : CELL.planks);
    for (let x = -w / 2 + 1.8; x < w / 2 - 1; x += 2.7) {
      b.add(new THREE.BoxGeometry(2, 1.5, 0.05), '#ffd08a', { at: [x + 0.3, y + 1.7, 5.02 - i / 2], glow: true });
      b.box(2.2, 1.7, 0.06, [x + 0.3, y + 1.7, 5.04 - i / 2], '#5a3b29', CELL.lattice);
    }
    b.box(w + 0.6, 0.12, 1.3, [0, y + 0.1, 5.7 - i / 2], '#6b4731', CELL.planks).box(w + 0.6, 0.7, 0.08, [0, y + 0.5, 6.3 - i / 2], '#6b4731', CELL.lattice);
    if (i < 2) b.roof(w + 3, 14 - i, 1.1, w - 5, [0, y + 3.2, 0], ROOF, 0.3);
  }
  b.roof(18, 12.5, 3.2, 9, [0, 10.4, 0], ROOF, 0.7);
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.45, 10, 8), '#ff7a4a', { at: [s * 2, 2.6, 6.8], scale: [1, 1.35, 1], glow: true });
}

function teahouse(b: Builder) {
  b.block(9, 1.6, 7, [0, -1.2, 0], STONE, CELL.stone).block(8, 2.7, 5, [0, 0.4, -0.8], '#7a5339', CELL.planks);
  b.add(new THREE.BoxGeometry(5.4, 1.7, 0.05), '#ffd9a0', { at: [0, 1.8, 1.73], glow: true });
  b.box(5.6, 1.9, 0.05, [0, 1.8, 1.75], '#6b4731', CELL.lattice).roof(11.5, 10, 3.6, 4.5, [0, 3, -0.4], '#94805a', 0.2);
  // Red parasol and benches
  b.post(0.05, 0.05, 2.7, [3.4, 0, 4.6], '#3a2b22').add(new THREE.ConeGeometry(1.7, 0.6, 16), '#c42b22', { at: [3.4, 2.8, 4.6] });
  for (const x of [2.2, 4.6]) b.block(1.7, 0.45, 0.7, [x, 0.1, 4.6], '#c42b22');
}

function lighthouse(b: Builder) {
  b.block(7, 2.4, 6, [4.5, -0.8, 0], '#f3f3ee', CELL.plaster).roof(8.4, 7.4, 1.3, 4, [4.5, 1.6, 0], '#b8482f', 0.05);
  b.post(2.4, 1.6, 13, [0, -1, 0], '#fafaf6', CELL.plaster, 16).post(2.2, 2.2, 0.4, [0, 12, 0], '#d9dcdd', undefined, 16);
  b.add(new THREE.CylinderGeometry(1.1, 1.1, 1.9, 12), '#fff2c0', { at: [0, 13.3, 0], glow: true });
  for (let i = 0; i < 8; i++) b.bar([Math.cos(i * 0.785) * 1.15, 12.3, Math.sin(i * 0.785) * 1.15], [Math.cos(i * 0.785) * 1.15, 14.3, Math.sin(i * 0.785) * 1.15], 0.05, '#c03a2a');
  b.add(new THREE.SphereGeometry(1.35, 14, 7, 0, 6.3, 0, 1.57), '#c03a2a', { at: [0, 14.2, 0] });
}

function lemon(b: Builder) {
  b.block(3.4, 0.5, 2.4, [0, -0.2, 0], '#e9e6dc', CELL.stone);
  const g = new THREE.SphereGeometry(1.25, 28, 18);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 1.25;
    const nub = Math.pow(Math.abs(y), 9) * 0.42 * Math.sign(y);
    p.setY(i, p.getY(i) * 1.1 + nub);
  }
  g.computeVertexNormals();
  b.add(g, '#ffd21c', { at: [0, 1.5, 0], rot: [0, 0, 1.35], cell: CELL.plaster });
  b.add(new THREE.SphereGeometry(0.5, 10, 6), '#4d8a2e', { at: [1.75, 2, 0], scale: [1.2, 0.14, 0.6], rot: [0, 0, 0.5] });
}

function ferry(b: Builder) {
  const hull = new THREE.CylinderGeometry(1, 0.8, 1, 4, 1);
  b.add(hull, '#f4f6f6', { at: [0, 1, 0], rot: [0, Math.PI / 4, 0], scale: [6, 3.4, 6] });
  b.block(8.6, 0.5, 30, [0, 2.2, 0], '#2f6f8f').block(8.4, 2.6, 28, [0, -0.4, 0], '#f4f6f6', CELL.plaster);
  b.block(7, 2.8, 17, [0, 2.7, -1], '#ffffff', CELL.windows).block(5.6, 2.4, 9, [0, 5.5, -3], '#ffffff', CELL.windows);
  b.post(0.9, 0.8, 3, [0, 7.9, -1], '#d4572f', undefined, 12).post(0.95, 0.9, 0.6, [0, 9.6, -1], '#22303a', undefined, 12);
  b.bar([0, 7.9, -6], [0, 12, -6], 0.08, '#dfe4e6');
}

function pirateShip(b: Builder) {
  // Lake Ashi sightseeing galleon
  b.block(7, 3.2, 24, [0, -0.6, 0], '#a3271f', CELL.planks).block(7.6, 0.4, 25, [0, 2.4, 0], '#d9a93a');
  b.add(new THREE.ConeGeometry(3.6, 8, 4), '#a3271f', { at: [0, 1, 15.5], rot: [Math.PI / 2, Math.PI / 4, 0], cell: CELL.planks });
  b.block(7.4, 3.4, 7, [0, 2.8, -9], '#7c1d18', CELL.windows).block(6.6, 2.4, 5, [0, 6.2, -10], '#a3271f', CELL.windows).block(7, 0.3, 5.6, [0, 8.6, -10], '#d9a93a');
  b.block(6, 2.4, 9, [0, 2.8, 1], '#efe3c4', CELL.windows);
  b.bar([0, 3, 17], [0, 7, 25], 0.16, '#6b4a2c');
  for (const [z, h] of [[-5, 19], [3, 22], [11, 17]] as const) {
    b.post(0.26, 0.14, h, [0, 2, z], '#6b4a2c');
    for (const [k, w] of [[0.42, 9], [0.7, 6.4]] as const) {
      b.box(w, 0.18, 0.18, [0, 2 + h * k + h * 0.12, z], '#6b4a2c');
      b.add(new THREE.CylinderGeometry(4, 4, w * 0.92, 8, 1, true, -0.75, 1.5), '#f7f0df', { at: [0, 2 + h * k, z - 2.8], rot: [0, 0, Math.PI / 2], scale: [h * 0.045, 1, 1] });
    }
    b.box(1.6, 0.8, 0.05, [0.8, 2 + h - 0.6, z], '#c42b22');
  }
}

/** Cable bridge superstructures. Towers straddle the road; cables follow its curve. */
function cableBridge(b: Builder, ctx: LandmarkContext, from: number, len: number, stayed: boolean) {
  const { path, terrain } = ctx;
  const origin = path.at(from);
  const local = (s: number, lat: number, y: number): [number, number, number] => {
    const p = path.offset(s, lat);
    return [p.x - origin.x, p.y - origin.y + y, p.z - origin.z];
  };
  const steel = stayed ? '#e6ebec' : '#c9d6da';
  const t0 = from + len * 0.24;
  const t1 = from + len * 0.76;
  const H = stayed ? 62 : 46;
  const W = 6.4;
  for (const t of [t0, t1]) {
    const deck = path.at(t);
    const foot = (terrain.waterLevel ?? deck.y - 30) - 6 - deck.y;
    const rot: [number, number, number] = [0, -deck.h, 0];
    const beam = (y: number, h: number, w = W * 2 + 2) => {
      const at = local(t, 0, y);
      b.box(w, h, 2, at, steel, undefined, rot);
    };
    for (const s of [-1, 1]) {
      if (stayed) {
        b.bar(local(t, s * 8.5, foot), local(t, s * 6.6, 0), 1.7, steel, 8);
        b.bar(local(t, s * 6.6, 0), local(t, s * 1.4, H * 0.62), 1.25, steel, 8);
        b.bar(local(t, s * 1.4, H * 0.6), local(t, s * 0.9, H), 0.9, steel, 8);
      } else {
        b.bar(local(t, s * (W + 0.8), foot), local(t, s * W, H), 1.15, steel, 8);
      }
    }
    beam(-3, 2);
    if (stayed) beam(H * 0.62, 2, 5);
    else {
      beam(H - 1.5, 2.2);
      beam(H * 0.52, 1.8);
      // Cross bracing above the road
      for (const s of [-1, 1]) b.bar(local(t, -s * W, H * 0.55), local(t, s * W, H - 2), 0.4, steel, 6);
    }
    b.block(22, 7, 14, local(t, 0, foot), '#a9a69d', CELL.plaster);
    b.add(new THREE.SphereGeometry(0.5, 8, 6), '#ff4a3a', { at: local(t, 0, H + 1), glow: true });
  }
  if (stayed) {
    for (const t of [t0, t1])
      for (const dir of [-1, 1])
        for (let i = 1; i <= 11; i++) {
          const reach = i * len * 0.0215;
          for (const s of [-1, 1]) b.bar(local(t, s * 0.9, H * 0.66 + i * H * 0.029), local(t + dir * reach, s * 5, 0.4), 0.075, '#f2f5f5', 4);
        }
    return;
  }
  const cableY = (s: number) => {
    if (s < t0) return H * Math.pow((s - from) / (t0 - from), 1.35) + 1.5;
    if (s > t1) return H * Math.pow((from + len - s) / (from + len - t1), 1.35) + 1.5;
    const u = ((s - t0) / (t1 - t0)) * 2 - 1;
    return 3.5 + (H - 3.5) * u * u;
  };
  const n = Math.round(len / 9);
  for (const sd of [-1, 1])
    for (let i = 0; i < n; i++) {
      const s = from + (i / n) * len;
      const s2 = from + ((i + 1) / n) * len;
      b.bar(local(s, sd * 5.4, cableY(s)), local(s2, sd * 5.4, cableY(s2)), 0.3, '#e9eeee', 6);
      if (i > 0) b.bar(local(s, sd * 5.4, 0), local(s, sd * 5.4, cableY(s)), 0.06, '#dfe6e8', 4);
    }
}

function islands(ctx: LandmarkContext, spec: LandmarkSpec): THREE.Group {
  const { path, terrain, mats, props } = ctx;
  const group = new THREE.Group();
  const rng = makeRng(Math.round(spec.at));
  const level = terrain.waterLevel ?? 0;
  const grass = new THREE.Color('#6d8a42');
  const wood = new THREE.Color('#50693a');
  const sand = new THREE.Color('#d8c79c');
  const trees: THREE.Matrix4[] = [];
  for (let i = 0; i < 6; i++) {
    const sd = i % 2 ? 1 : -1;
    const at = path.offset(spec.at + (i - 2) * 130 + rng() * 60, sd * (230 + rng() * 420));
    const r = 60 + rng() * 90;
    const h = r * (0.4 + rng() * 0.35);
    const seg = 40;
    const g = new THREE.PlaneGeometry(r * 2.2, r * 2.2, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const z = p.getZ(k);
      const n = fbm((x + at.x) / 42, (z + at.z) / 42, 4);
      const d = Math.hypot(x, z * 1.25) / r + n * 0.4;
      const y = h * Math.pow(1 - smoothstep(0, 1, d), 0.8) * (1 + n * 0.8) - 3;
      p.setY(k, y);
      c.copy(grass).lerp(wood, smoothstep(-0.2, 0.3, n)).lerp(sand, 1 - smoothstep(0.5, 3, y));
      col.set([c.r, c.g, c.b], k * 3);
      if (y > 3 && rng() < 0.75)
        trees.push(new THREE.Matrix4().makeRotationY(rng() * 6).scale(new THREE.Vector3(1.3, 0.9 + rng() * 0.4, 1.3)).setPosition(at.x + x + rng() * 5, level + y - 2.2, at.z + z + rng() * 5));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats.ground);
    m.position.set(at.x, level, at.z);
    group.add(m);
  }
  const woods = new THREE.InstancedMesh(props.broadleaf.body, mats.foliage, trees.length);
  trees.forEach((t, i) => woods.setMatrixAt(i, t));
  group.add(woods);
  return group;
}

let puff: THREE.Texture | null = null;
function puffTexture(): THREE.Texture {
  if (puff) return puff;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  puff = new THREE.CanvasTexture(c);
  return puff;
}

function steam(mats: Materials): Landmark {
  const b = new Builder();
  const rng = makeRng(3);
  for (let i = 0; i < 12; i++)
    b.add(new THREE.IcosahedronGeometry(0.7 + rng() * 1.4, 0), i % 3 ? '#cfc4a0' : '#d9cf6a', { at: [(rng() - 0.5) * 15, 0, (rng() - 0.5) * 12], cell: CELL.plaster });
  const group = meshes(b, mats);
  const sprites = Array.from({ length: 16 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), depthWrite: false, transparent: true }));
    s.userData.o = i / 16;
    s.userData.x = (rng() - 0.5) * 9;
    group.add(s);
    return s;
  });
  return {
    group,
    update: (time) => {
      for (const s of sprites) {
        const t = (time * 0.11 + s.userData.o) % 1;
        s.position.set(s.userData.x + t * 7, t * 20, Math.sin(s.userData.o * 20) * 4);
        s.scale.setScalar(3 + t * 13);
        s.material.opacity = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.75;
      }
    },
  };
}

function ropeway(ctx: LandmarkContext, spec: LandmarkSpec): Landmark {
  const { path, terrain, mats } = ctx;
  const n = 5;
  const len = spec.length ?? 800;
  const o = path.at(spec.at);
  const b = new Builder();
  const tops: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const p = path.offset(spec.at + (i / (n - 1)) * len, -34 + i * 17);
    const y = terrain.height(p.x, p.z);
    const top = Math.max(y, p.y) + 25;
    tops.push(new THREE.Vector3(p.x - o.x, top - o.y, p.z - o.z));
    const base: [number, number, number] = [p.x - o.x, y - o.y - 2, p.z - o.z];
    // The middle pylon would stand in the road, so only its cable passes over
    if (i === 2) continue;
    for (const [dx, dz] of [[-2.4, -2.4], [2.4, -2.4], [2.4, 2.4], [-2.4, 2.4]]) b.bar([base[0] + dx, base[1], base[2] + dz], [base[0] + dx * 0.2, top - o.y, base[2] + dz * 0.2], 0.2, '#d8dddf');
    b.box(6, 0.4, 0.5, [base[0], top - o.y, base[2]], '#c23a22');
  }
  const along = (t: number, side: number) => {
    const f = Math.min(n - 1.001, t * (n - 1));
    const i = Math.floor(f);
    const k = f - i;
    const v = tops[i].clone().lerp(tops[i + 1], k);
    v.y -= 4 * k * (1 - k) * 4;
    v.x += side * 2.6;
    return v;
  };
  for (const s of [-1, 1])
    for (let i = 0; i < 48; i++) b.bar(along(i / 48, s).toArray(), along((i + 1) / 48, s).toArray(), 0.05, '#30353a', 4);
  const group = meshes(b, mats);
  const cabin = new Builder();
  cabin.bar([0, 0, 0], [0, -2, 0], 0.07, '#30353a').block(2.6, 2.4, 3.2, [0, -4.4, 0], '#d9432b', CELL.windows).block(2.7, 0.25, 3.3, [0, -2.1, 0], '#f2f2ee').block(2.7, 0.5, 3.3, [0, -4.6, 0], '#f2f2ee');
  const cars = Array.from({ length: 10 }, () => {
    const c = meshes(cabin, mats);
    group.add(c);
    return c;
  });
  return {
    group,
    update: (time) =>
      cars.forEach((c, i) => {
        const s = i % 2 ? 1 : -1;
        const t = (time * 0.006 + i / 10) % 1;
        c.position.copy(along(s > 0 ? t : 1 - t, s));
      }),
  };
}

const alongRoad = new Set<LandmarkType>(['suspension', 'cablestay', 'ropeway']);

export function makeLandmark(spec: LandmarkSpec, ctx: LandmarkContext): Landmark {
  const { path, terrain, mats } = ctx;
  const b = new Builder();
  let result: Landmark | null = null;

  switch (spec.type) {
    case 'castle': castle(b); break;
    case 'pagoda': pagoda(b); break;
    case 'temple': temple(b); break;
    case 'sanmon': sanmon(b); break;
    case 'phoenix': phoenix(b); break;
    case 'ryokan': ryokan(b); break;
    case 'teahouse': teahouse(b); break;
    case 'lighthouse': lighthouse(b); break;
    case 'lemon': lemon(b); break;
    case 'ferry': ferry(b); break;
    case 'pirateShip': pirateShip(b); break;
    case 'torii': torii(b, 10.4, 8.2); break;
    case 'waterTorii': torii(b, 11, 13); break;
    case 'suspension': cableBridge(b, ctx, spec.at, spec.length ?? 600, false); break;
    case 'cablestay': cableBridge(b, ctx, spec.at, spec.length ?? 600, true); break;
    case 'steam': result = steam(mats); break;
    case 'ropeway': result = ropeway(ctx, spec); break;
    case 'islands': return { group: islands(ctx, spec) };
    case 'toriiTunnel': {
      const one = new Builder();
      torii(one, 8.9, 5.4);
      const { body } = one.build();
      const n = Math.floor((spec.length ?? 200) / 2.6);
      const mesh = new THREE.InstancedMesh(body, mats.solid, n);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        const p = path.at(spec.at + i * 2.6);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -p.h);
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 1 + (i % 3) * 0.03, 1)));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      const group = new THREE.Group();
      group.add(mesh);
      return { group };
    }
    case 'summit': {
      for (const x of [-5.4, 5.4]) b.post(0.3, 0.26, 6.4, [x, -0.5, 0], TIMBER, CELL.bark, 10);
      b.box(12.4, 0.35, 0.4, [0, 5.7, 0], TIMBER, CELL.bark).roof(13.4, 1.8, 0.7, 12, [0, 5.95, 0], ROOF, 0.1);
      const group = meshes(b, mats);
      const board = sign(spec.text ?? '峠', 6.4, 1.7, { bg: '#3f2a1c', fg: '#f7ecd2', border: '#b48a4a', sub: 'SUMMIT · 頂上' });
      board.position.set(0, 4.55, 0.1);
      group.add(board);
      result = { group };
      break;
    }
  }
  const out = result ?? { group: meshes(b, mats) };
  const { group } = out;

  if (alongRoad.has(spec.type)) {
    const p = path.at(spec.at);
    group.position.set(p.x, p.y, p.z);
    return out;
  }

  const lat = spec.lat ?? 0;
  const p = path.offset(spec.at, lat);
  let y = p.y + (spec.up ?? 0);
  if (spec.float && terrain.waterLevel !== null) y = terrain.waterLevel;
  group.position.set(p.x, y, p.z);
  group.rotation.y = -p.h - (lat === 0 ? 0 : (Math.sign(lat) * Math.PI) / 2) + (spec.yaw ?? (spec.float ? 1.2 : 0));
  if (spec.type === 'waterTorii') group.rotation.y = -p.h - 0.9;
  group.scale.setScalar(spec.scale ?? 1);
  if (spec.type === 'ferry' || spec.type === 'pirateShip') {
    const base = y;
    out.update = (time) => {
      group.position.y = base + Math.sin(time * 0.7) * 0.18;
      group.rotation.z = Math.sin(time * 0.5) * 0.014;
    };
  }
  return out;
}

/** Overhead arch spanning the road. */
export function makeArch(ctx: LandmarkContext, at: number, text: string, sub: string, color: string, big: boolean): THREE.Group {
  const b = new Builder();
  const h = big ? 8.4 : 6;
  const w = 11.4;
  const dark = '#23262b';
  for (const s of [-1, 1]) {
    b.block(1, h, 1, [(s * w) / 2, -0.4, 0], color);
    b.block(1.5, 0.5, 1.5, [(s * w) / 2, -0.3, 0], dark);
    if (big)
      for (let k = 0; k < 5; k++) b.block(1.04, 0.35, 1.04, [(s * w) / 2, 1 + k * 1.4, 0], '#ffffff');
  }
  const bh = big ? 2.7 : 1.7;
  b.box(w + 1, bh, 0.8, [0, h - bh / 2, 0], color);
  if (big) {
    b.roof(w + 4.4, 3.4, 1.5, w - 1, [0, h, 0], ROOF, 0.5);
    for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(0.27, 10, 8), '#ff8a4e', { at: [-4.8 + i * 1.2, h - bh - 0.42, 0], scale: [1, 1.3, 1], glow: true });
  }
  const group = meshes(b, ctx.mats);
  for (const s of [1, -1]) {
    const board = sign(text, w - 0.8, bh - 0.3, { bg: color, fg: '#ffffff', sub }, true);
    board.position.set(0, h - bh / 2, s * 0.42);
    if (s < 0) board.rotation.y = Math.PI;
    group.add(board);
  }
  const p = ctx.path.at(at);
  group.position.set(p.x, p.y, p.z);
  group.rotation.y = -p.h;
  return group;
}

/** Roadside board: place names and distance-to-go markers. */
export function makeBoard(ctx: LandmarkContext, at: number, lat: number, text: string, sub: string, bg: string, raise = 0): THREE.Group {
  const b = new Builder();
  const w = 3.4;
  const h = 1.45;
  for (const x of [-1.2, 1.2]) b.post(0.06, 0.06, 3.7 + raise, [x, -0.8, 0], '#c9cfd2');
  b.box(w + 0.1, h + 0.1, 0.06, [0, 2.6 + raise, -0.05], '#f4f6f6');
  const group = meshes(b, ctx.mats);
  const face = sign(text, w, h, { bg, fg: '#ffffff', border: '#ffffff', sub });
  face.position.set(0, 2.6 + raise, 0.07);
  group.add(face);
  const p = ctx.path.offset(at, lat);
  group.position.set(p.x, p.y, p.z);
  group.rotation.y = -p.h - Math.sign(lat) * 0.18;
  return group;
}

/** Cheering crowd behind barriers on the run-in to the finish. */
export function makeCrowd(ctx: LandmarkContext, from: number, to: number): Landmark {
  const { path, mats } = ctx;
  const person = new Builder();
  // Shirts are a separate mesh so the per-person tint doesn't colour skin and flags
  const shirt = new Builder();
  shirt.post(0.21, 0.18, 0.62, [0, 0.82, 0], '#ffffff', undefined, 10);
  person.post(0.13, 0.17, 0.85, [0, 0, 0], '#3a4152');
  person.add(new THREE.SphereGeometry(0.125, 10, 8), '#e9bd9a', { at: [0, 1.6, 0] }).add(new THREE.SphereGeometry(0.137, 10, 6, 0, 6.3, 0, 1.6), '#2a211d', { at: [0, 1.63, -0.02] });
  person.bar([-0.2, 1.35, 0], [-0.34, 1.85, 0.1], 0.045, '#e9bd9a').bar([0.2, 1.35, 0], [0.36, 1.8, 0.12], 0.045, '#e9bd9a');
  person.bar([0.36, 1.7, 0.12], [0.4, 2.3, 0.14], 0.012, '#eeeeee', 4).box(0.34, 0.22, 0.01, [0.57, 2.2, 0.14], '#ffffff').add(new THREE.CircleGeometry(0.07, 12), '#d0202a', { at: [0.57, 2.2, 0.15] });
  const { body } = person.build();
  const shirtBody = shirt.build().body;
  const rng = makeRng(9);
  const shirts = ['#d8433a', '#2f6fb5', '#f0c23b', '#3b9b63', '#f3f3f0', '#8d56a8', '#ef8a3c', '#55b9c9'].map((c) => new THREE.Color(c));
  const list: { p: THREE.Vector3; yaw: number; o: number; s: number }[] = [];
  const barrier = new Builder();
  const o = path.at(to);
  for (let s = from; s < to; s += 0.75)
    for (const sd of [-1, 1]) {
      if (Math.abs(s - path.total) < 1.5) continue;
      const near = smoothstep(from, path.total - 20, s);
      for (const row of [0, 1]) {
        if (rng() > 0.25 + near * 0.65 - row * 0.2) continue;
        const p = path.offset(s + rng() * 0.4, sd * (5.55 + row * 0.7 + rng() * 0.2));
        list.push({ p: new THREE.Vector3(p.x, p.y + 0.1 + row * 0.12, p.z), yaw: -p.h - (sd * Math.PI) / 2 + (rng() - 0.5) * 0.9, o: rng() * 6.3, s: 0.88 + rng() * 0.2 });
      }
    }
  for (let s = from; s < to; s += 2.5)
    for (const sd of [-1, 1]) {
      if (Math.abs(s + 1.25 - path.total) < 1.8) continue;
      const p = path.offset(s + 1.25, sd * 4.95);
      barrier.box(0.06, 0.8, 2.4, [p.x - o.x, p.y - o.y + 0.7, p.z - o.z], Math.floor(s / 2.5) % 2 ? '#f7f7f4' : '#d3352c', undefined, [0, -p.h, 0]);
    }
  const group = new THREE.Group();
  const fence = meshes(barrier, mats);
  fence.position.set(o.x, o.y, o.z);
  const crowd = new THREE.InstancedMesh(body, mats.solid, list.length);
  const shirts3d = new THREE.InstancedMesh(shirtBody, mats.solid, list.length);
  // One set of transforms drives both meshes
  shirts3d.instanceMatrix = crowd.instanceMatrix;
  crowd.castShadow = shirts3d.castShadow = true;
  crowd.frustumCulled = shirts3d.frustumCulled = false;
  list.forEach((_, i) => shirts3d.setColorAt(i, shirts[Math.floor(rng() * shirts.length)]));
  group.add(fence, crowd, shirts3d);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  return {
    group,
    update: (time) => {
      list.forEach((f, i) => {
        v.copy(f.p);
        v.y += Math.max(0, Math.sin(time * 6.5 + f.o)) * 0.16;
        crowd.setMatrixAt(i, m.compose(v, q.setFromAxisAngle(up, f.yaw + Math.sin(time * 3 + f.o) * 0.12), new THREE.Vector3(f.s, f.s, f.s)));
      });
      crowd.instanceMatrix.needsUpdate = true;
    },
  };
}
