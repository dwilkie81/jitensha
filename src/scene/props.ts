import * as THREE from 'three';
import { Builder, type BuiltGeometry } from './builder';
import { makeRng } from './noise';
import { CELL } from './textures';

export type PropName =
  | 'broadleaf'
  | 'cedar'
  | 'pine'
  | 'sakura'
  | 'maple'
  | 'mikan'
  | 'palm'
  | 'bamboo'
  | 'bush'
  | 'grass'
  | 'susuki'
  | 'rock'
  | 'stoneLantern'
  | 'vending'
  | 'pole'
  | 'machiya'
  | 'shop'
  | 'house'
  | 'chevron'
  | 'mirror'
  | 'railPost'
  | 'bridgePost'
  | 'woodPost'
  | 'redPost'
  | 'lamp'
  | 'nobori'
  | 'cone';

export interface Prop extends BuiltGeometry {
  /** Foliage sways in the breeze */
  sways: boolean;
  shadow: boolean;
  /** Per-instance tints picked at random */
  tints: THREE.Color[];
}

const tint = (...c: string[]) => c.map((s) => new THREE.Color(s));

type Maker = (b: Builder, rng: () => number) => void;

const makers: Record<PropName, Maker> = {
  broadleaf: (b, rng) => {
    b.post(0.3, 0.16, 3.6, [0, -0.4, 0], '#6b5644', CELL.bark, 6);
    b.bar([0, 2, 0], [1.5, 4.2, 0.4], 0.1, '#5d4a3a').bar([0, 2.4, 0], [-1.4, 4.4, -0.5], 0.09, '#5d4a3a');
    b.crown([0, 5.6, 0], 2.3, 0.85, 20, 2.5, '#6f9a3c', CELL.leaf, rng);
    b.crown([1.5, 4.5, 0.6], 1.6, 0.85, 12, 2.1, '#658f37', CELL.leaf, rng);
    b.crown([-1.5, 4.7, -0.5], 1.7, 0.85, 12, 2.1, '#79a544', CELL.leaf, rng);
  },
  cedar: (b, rng) => {
    b.post(0.36, 0.06, 12.5, [0, -0.5, 0], '#7a5641', CELL.bark, 6);
    const layers = 10;
    for (let l = 0; l < layers; l++) {
      const t = l / (layers - 1);
      const y = 2.3 + t * 9.6;
      const len = 2.9 * (1 - t) + 0.75;
      const n = l < 7 ? 6 : 4;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + l * 0.9 + rng() * 0.4;
        const droop = 0.42 - t * 0.6;
        b.card(
          len,
          len * 0.82,
          [Math.cos(a) * len * 0.46, y - Math.sin(droop) * len * 0.4, Math.sin(a) * len * 0.46],
          [(k % 2 ? 1 : -1) * 1.15, -a, -droop, ],
          '#4c6b41',
          CELL.needle,
          [0, y - 1.8, 0],
          0.72 + t * 0.4
        );
      }
    }
  },
  pine: (b, rng) => {
    b.bar([0, -0.5, 0], [0.7, 3, 0.2], 0.24, '#7c5a48', 6);
    b.bar([0.7, 3, 0.2], [0.1, 6.2, -0.3], 0.16, '#7c5a48', 6);
    b.bar([0.5, 3.4, 0], [2.6, 4.4, 0.6], 0.08, '#7c5a48').bar([0.4, 4.2, 0], [-1.9, 5.2, -0.4], 0.08, '#7c5a48');
    b.crown([0.1, 6.7, -0.3], 1.9, 0.4, 12, 1.9, '#48713c', CELL.needle, rng);
    b.crown([2.5, 4.8, 0.6], 1.5, 0.38, 9, 1.7, '#41683a', CELL.needle, rng);
    b.crown([-1.8, 5.5, -0.4], 1.5, 0.38, 9, 1.7, '#4d7740', CELL.needle, rng);
  },
  sakura: (b, rng) => {
    b.post(0.3, 0.2, 2.2, [0, -0.4, 0], '#4f3c3a', CELL.bark, 6);
    for (const [x, y, z] of [[1.7, 3.6, 0.5], [-1.6, 3.8, 0.6], [0.2, 4.4, -1.4]] as const)
      b.bar([0, 1.6, 0], [x, y, z], 0.11, '#4f3c3a');
    b.crown([0, 4.9, 0], 2.1, 0.7, 18, 2.3, '#f6c3d3', CELL.blossom, rng);
    b.crown([1.9, 4.1, 0.6], 1.6, 0.7, 12, 2, '#f3b4c8', CELL.blossom, rng);
    b.crown([-1.8, 4.3, 0.5], 1.7, 0.7, 12, 2, '#fad3de', CELL.blossom, rng);
  },
  maple: (b, rng) => {
    b.post(0.22, 0.13, 2.2, [0, -0.4, 0], '#5a463c', CELL.bark, 6);
    b.bar([0, 1.6, 0], [1.4, 3.3, 0.3], 0.08, '#5a463c').bar([0, 1.6, 0], [-1.3, 3.5, 0.3], 0.08, '#5a463c');
    b.crown([0, 4.3, 0], 1.8, 0.62, 16, 2.1, '#c9542f', CELL.maple, rng);
    b.crown([1.5, 3.5, 0.3], 1.4, 0.55, 11, 1.8, '#b54329', CELL.maple, rng);
    b.crown([-1.4, 3.7, 0.3], 1.5, 0.55, 11, 1.8, '#cf7433', CELL.maple, rng);
  },
  mikan: (b, rng) => {
    b.post(0.13, 0.1, 1.1, [0, -0.4, 0], '#6b5644', CELL.bark, 5);
    b.crown([0, 1.7, 0], 1.3, 0.85, 16, 1.5, '#4f8a35', CELL.leaf, rng);
    for (let i = 0; i < 20; i++) {
      const a = rng() * 6.28;
      const y = rng() * 1.3 - 0.5;
      const r = 1.32 * Math.sqrt(Math.max(0.1, 1 - (y / 1.3) ** 2));
      b.add(new THREE.OctahedronGeometry(0.11, 1), '#ff9416', { at: [Math.cos(a) * r, 1.7 + y, Math.sin(a) * r] });
    }
  },
  palm: (b) => {
    b.post(0.2, 0.15, 5.2, [0, -0.4, 0], '#8a7358', CELL.bark, 7);
    for (let k = 0; k < 14; k++) {
      const a = k * 2.4;
      const droop = -0.75 + (k / 14) * 1.5;
      const r = Math.cos(droop) * 1.05;
      b.card(2.3, 1.1, [Math.cos(a) * r, 4.9 + Math.sin(droop) * 1.05, Math.sin(a) * r], [0.5, -a, droop], '#6b9440', CELL.palm, [0, 4, 0]);
    }
  },
  bamboo: (b, rng) => {
    for (let k = 0; k < 6; k++) {
      const x = (rng() - 0.5) * 2;
      const z = (rng() - 0.5) * 2;
      const h = 9 + rng() * 4;
      const lx = (rng() - 0.5) * 1.6;
      const lz = 0.4 + rng() * 1.6; // Tips lean towards the road
      const c = ['#7fa045', '#8fae4e', '#6d9440'][k % 3];
      b.bar([x, -0.5, z], [x + lx * 0.25, h * 0.6, z + lz * 0.25], 0.075, c, 5);
      b.bar([x + lx * 0.25, h * 0.6, z + lz * 0.25], [x + lx, h, z + lz], 0.05, c, 4);
      for (let j = 0; j < 6; j++) {
        const t = 0.5 + (j / 6) * 0.52;
        const a = rng() * 6.28;
        const sz = 2.5 - j * 0.12;
        b.card(sz, sz, [x + lx * t * t + Math.cos(a) * 0.6, h * t, z + lz * t * t + Math.sin(a) * 0.6], [(rng() - 0.5) * 0.9, a, 0], '#8da655', CELL.bambooLeaf, [x, h * 0.45, z], 0.7 + 0.4 * t);
      }
    }
  },
  bush: (b, rng) => {
    b.crown([0, 0.45, 0], 0.95, 0.75, 11, 1.25, '#6a923f', CELL.leaf, rng);
  },
  grass: (b) => {
    for (let k = 0; k < 2; k++) b.card(1.7, 0.6, [0, 0.22, 0], [0, k * 1.6 + 0.3, 0], '#7d9648', CELL.grass, [0, -3, 0]);
  },
  susuki: (b) => {
    for (let k = 0; k < 2; k++) b.card(1.5, 1.8, [0, 0.8, 0], [0, k * 1.6 + 0.2, 0], '#dcc48a', CELL.susuki, [0, -3, 0]);
  },
  rock: (b, rng) => {
    const g = new THREE.IcosahedronGeometry(0.8, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
      if (!seen.has(key)) seen.set(key, 0.72 + rng() * 0.5);
      const k = seen.get(key)!;
      p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * 0.75, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    b.add(g, '#8b8a84', { at: [0, 0.15, 0], cell: CELL.plaster });
  },
  stoneLantern: (b) => {
    const c = '#a3a39b';
    b.block(0.7, 0.35, 0.7, [0, -0.15, 0], c, CELL.plaster).post(0.15, 0.13, 0.9, [0, 0.2, 0], c, CELL.plaster);
    b.block(0.56, 0.12, 0.56, [0, 1.1, 0], c);
    b.add(new THREE.BoxGeometry(0.34, 0.32, 0.34), '#ffd98a', { at: [0, 1.38, 0], glow: true });
    for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) b.block(0.08, 0.34, 0.08, [x, 1.21, z], c);
    b.add(new THREE.ConeGeometry(0.56, 0.36, 6), c, { at: [0, 1.72, 0] });
    b.add(new THREE.SphereGeometry(0.09, 6, 5), c, { at: [0, 1.95, 0] });
  },
  vending: (b) => {
    for (const [x, c] of [[-0.55, '#c9281f'], [0.55, '#f1f3f4']] as const) {
      b.block(1.02, 1.85, 0.75, [x, 0, 0], c);
      b.add(new THREE.BoxGeometry(0.84, 0.85, 0.04), '#e8f5ff', { at: [x, 1.3, 0.38], glow: true });
      for (let r = 0; r < 3; r++)
        for (let k = 0; k < 6; k++)
          b.block(0.09, 0.19, 0.05, [x - 0.33 + k * 0.132, 0.95 + r * 0.27, 0.4], ['#2f7d4a', '#d6402b', '#3767b1', '#e2b23a', '#6b3f28'][(k + r * 2) % 5]);
      b.block(0.6, 0.2, 0.04, [x, 0.25, 0.38], '#22262b');
    }
  },
  pole: (b) => {
    b.post(0.17, 0.12, 9.5, [0, -0.5, 0], '#a7a49c', CELL.plaster);
    b.box(0.1, 0.1, 2, [0, 8.4, 0], '#7d7f80').box(0.1, 0.1, 1.6, [0, 7.7, 0], '#7d7f80');
    b.post(0.26, 0.26, 0.8, [0.36, 6.6, 0], '#b6bbbd');
    b.block(0.36, 0.9, 0.05, [0, 1.6, 0.17], '#f2d437');
  },
  machiya: (b) => {
    b.block(8, 2, 7.4, [0, -2, 0], '#77736b', CELL.stone);
    b.block(8, 3, 7, [0, 0, 0], '#6b4a34', CELL.planks).block(7.8, 2.3, 6.4, [0, 3, -0.3], '#e4d8c0', CELL.plaster);
    for (const [x, w] of [[-2.1, 2.8], [2.6, 1.8]] as const) b.add(new THREE.BoxGeometry(w, 2, 0.04), '#d99a55', { at: [x, 1.3, 3.5], glow: true });
    b.box(3, 2.3, 0.12, [-2.1, 1.3, 3.56], '#7a4f35', CELL.lattice).box(2, 2.3, 0.12, [2.6, 1.3, 3.56], '#7a4f35', CELL.lattice);
    for (const x of [-2.4, 0, 2.4]) {
      b.add(new THREE.BoxGeometry(1.7, 0.95, 0.04), '#ffcf86', { at: [x, 4.1, 2.92], glow: true });
      b.box(1.8, 1.05, 0.05, [x, 4.1, 2.93], '#553722', CELL.lattice);
    }
    b.box(1.5, 0.75, 0.05, [0.45, 2.15, 3.66], '#27406b');
    b.add(new THREE.BoxGeometry(8.5, 0.14, 1.9), '#6e757e', { at: [0, 3.05, 4.2], rot: [0.36, 0, 0], cell: CELL.tile });
    b.gable(8.6, 8.2, 1.9, [0, 5.25, -0.3], '#6e757e', '#e4d8c0');
    b.add(new THREE.SphereGeometry(0.27, 8, 6), '#ff7a4a', { at: [1.6, 2.1, 4.2], scale: [1, 1.35, 1], glow: true });
  },
  shop: (b) => {
    b.block(8, 2, 7.4, [0, -2, 0], '#77736b', CELL.stone);
    b.block(8, 3.1, 7, [0, 0, 0], '#d9cfba', CELL.plaster).block(7.8, 2.6, 6.6, [0, 3.1, 0], '#cbb798', CELL.windows);
    b.add(new THREE.BoxGeometry(6.4, 1.9, 0.05), '#ffe2ab', { at: [0, 1.35, 3.52], glow: true });
    b.box(6.6, 2.1, 0.05, [0, 1.35, 3.54], '#4c3627', CELL.lattice);
    for (let i = 0; i < 8; i++) b.box(0.95, 0.06, 1.7, [-3.33 + i * 0.95, 2.75, 4.2], i % 2 ? '#f2ede2' : '#b23a2e', undefined, [0.35, 0, 0]);
    b.gable(8.6, 7.8, 1.7, [0, 5.7, 0], '#4d5a68', '#cbb798');
  },
  house: (b) => {
    b.block(9, 2, 7.4, [0, -2, 0], '#8c8a84', CELL.stone);
    b.block(9, 2.8, 7, [0, 0, 0], '#ece5d6', CELL.plaster).block(6.6, 2.5, 5.6, [-0.8, 3.1, 0], '#e3d9c6', CELL.windows);
    b.box(3.6, 1.9, 0.06, [-1.6, 1.25, 3.53], '#dfe6e8', CELL.windows).block(1.1, 2.1, 0.08, [2.4, 0, 3.52], '#5b4030', CELL.planks);
    b.roof(10.4, 8.4, 1.3, 4.6, [0, 2.8, 0], '#5c6c7d', 0.12).roof(8, 7, 1.6, 3, [-0.8, 5.6, 0], '#5c6c7d', 0.12);
    b.block(9.6, 1, 0.16, [0, 0, 4.9], '#b8b2a5', CELL.stone);
  },
  chevron: (b) => {
    b.post(0.05, 0.05, 1.6, [0, -0.4, 0], '#9aa0a5').block(0.8, 0.8, 0.05, [0, 0.9, 0], '#f4c51c');
    for (const s of [1, -1]) b.box(0.5, 0.15, 0.02, [0, 1.3 + s * 0.15, 0.04], '#16181b', undefined, [0, 0, -s * 0.7]);
  },
  mirror: (b) => {
    b.post(0.06, 0.06, 3, [0, -0.4, 0], '#e8751a').add(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 20), '#e8751a', { at: [0, 2.8, 0], rot: [1.45, 0, 0] });
    b.add(new THREE.CylinderGeometry(0.39, 0.39, 0.05, 20), '#c9dfea', { at: [0, 2.79, 0.05], rot: [1.45, 0, 0] });
  },
  railPost: (b) => {
    b.post(0.06, 0.06, 1.3, [0, -0.5, 0], '#dfe2e3', undefined, 6);
  },
  bridgePost: (b) => {
    b.block(0.1, 1.25, 0.16, [0, 0, 0], '#cfd8dc');
  },
  woodPost: (b) => {
    b.block(0.28, 1.35, 0.28, [0, -0.2, 0], '#8a6a4b', CELL.planks).add(new THREE.ConeGeometry(0.24, 0.16, 4), '#5f4833', { at: [0, 1.22, 0], rot: [0, 0.785, 0] });
  },
  redPost: (b) => {
    b.block(0.24, 1.4, 0.24, [0, -0.2, 0], '#c23a22').add(new THREE.SphereGeometry(0.18, 8, 6), '#2a2522', { at: [0, 1.32, 0] });
  },
  lamp: (b) => {
    b.post(0.1, 0.06, 7, [0, -0.1, 0], '#c3ccd1').bar([0, 6.85, 0], [0, 7.2, 1.8], 0.05, '#c3ccd1').box(0.25, 0.1, 0.7, [0, 7.18, 1.9], '#e5eaec');
  },
  nobori: (b) => {
    b.post(0.03, 0.03, 3.7, [0, -0.2, 0], '#e8e8e8').box(0.8, 0.03, 0.03, [0.38, 3.35, 0], '#e8e8e8');
    b.add(new THREE.PlaneGeometry(0.75, 2.5, 1, 1), '#ffffff', { at: [0.42, 2.05, 0] });
    b.add(new THREE.CircleGeometry(0.24, 14), '#f6e8b0', { at: [0.42, 2.7, 0.02] }).add(new THREE.CircleGeometry(0.24, 14), '#f6e8b0', { at: [0.42, 2.7, -0.02], rot: [0, Math.PI, 0] });
  },
  cone: (b) => {
    b.block(0.42, 0.05, 0.42, [0, 0, 0], '#d9480f').add(new THREE.ConeGeometry(0.16, 0.7, 10), '#f4611a', { at: [0, 0.4, 0] }).post(0.115, 0.085, 0.15, [0, 0.37, 0], '#ffffff', undefined, 10);
  },
};

const SWAYS = new Set<PropName>(['broadleaf', 'cedar', 'pine', 'sakura', 'maple', 'mikan', 'palm', 'bamboo', 'bush', 'grass', 'susuki', 'nobori']);
const NO_SHADOW = new Set<PropName>(['grass', 'susuki', 'railPost', 'bridgePost']);

const TINTS: Partial<Record<PropName, THREE.Color[]>> = {
  broadleaf: tint('#ffffff', '#e9f0c4', '#c9e0b4', '#ffe9b0', '#d6ecd0'),
  cedar: tint('#ffffff', '#dcebd2', '#c9dcc8', '#f2f0cc'),
  pine: tint('#ffffff', '#dcebd2'),
  maple: tint('#ffffff', '#ffd9a0', '#ffc2a8', '#ffeeb0'),
  bamboo: tint('#ffffff', '#e6f2c4', '#f6f1bd'),
  sakura: tint('#ffffff', '#ffeef4', '#fbdde6'),
  bush: tint('#ffffff', '#dbe8c4', '#f1e6b8'),
  grass: tint('#ffffff', '#e7eec0', '#cfe0b0', '#f5e7b0'),
  susuki: tint('#ffffff', '#f7ecd0', '#ead9b0'),
  rock: tint('#ffffff', '#d9d5cc', '#c4c8c6'),
  house: tint('#ffffff', '#f0e6d8', '#dfe5e8', '#f3e3cf'),
  machiya: tint('#ffffff', '#ead8c4', '#d9cfc6'),
  shop: tint('#ffffff', '#efe3d0', '#dbe4e2'),
  nobori: tint('#d62f2a', '#1f5fae', '#e58a17', '#2d8a57'),
};

export function makeProps(): Record<PropName, Prop> {
  const out = {} as Record<PropName, Prop>;
  let seed = 11;
  for (const name of Object.keys(makers) as PropName[]) {
    const b = new Builder();
    makers[name](b, makeRng(seed++));
    out[name] = {
      ...b.build(),
      sways: SWAYS.has(name),
      shadow: !NO_SHADOW.has(name),
      tints: TINTS[name] ?? tint('#ffffff'),
    };
  }
  return out;
}
