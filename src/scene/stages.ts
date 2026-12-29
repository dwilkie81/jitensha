import type { JapanRoute, RouteId, RouteSegment } from '../types/game';
import type { LandmarkType } from './landmarks';
import type { PropName } from './props';

/** Ground shape on one side of the road, as heights above the road at 30, 120 and 500 m out. */
export interface Side {
  rise: [number, number, number];
  rough: number;
  /** 1 = drops into the sea or lake */
  water: number;
  /** Distance from the road at which the ground starts dropping to the water */
  shore: number;
  /** 1 = a river runs alongside */
  river: number;
}

export type Ground = 'grass' | 'forest' | 'town' | 'rock' | 'moss' | 'susuki';

export interface Scatter {
  prop: PropName;
  /** Count per 100 m of road, both sides together */
  per100: number;
  near: number;
  far: number;
  scale?: [number, number];
  side?: -1 | 1;
}

export interface Row {
  props: PropName[];
  spacing: number;
  lat: number;
  side?: -1 | 1;
}

export interface Zone {
  /** Bend strength (peak heading swing in radians) and length of one S-bend (m) */
  bend: number;
  wave: number;
  left: Side;
  right: Side;
  ground: Ground;
  scatter: Scatter[];
  rows: Row[];
  guard: 'none' | 'left' | 'right' | 'both';
  /** Overhead wires along the left side */
  poles?: boolean;
  drift?: 'petal' | 'leaf' | 'none';
}

export type BridgeStyle = 'steel' | 'wood' | 'red';

export interface Bridge {
  from: number;
  to: number;
  style: BridgeStyle;
  /** 'sea' drops to the stage water level; a number is a river valley of that depth */
  floor: 'sea' | number;
}

export interface LandmarkSpec {
  type: LandmarkType;
  at: number;
  /** Sideways offset, positive = right */
  lat?: number;
  /** Levelled ground radius and height above the road */
  pad?: number;
  up?: number;
  scale?: number;
  /** Extra yaw; by default landmarks beside the road face it */
  yaw?: number;
  float?: boolean;
  /** Length along the road, for landmarks that follow it */
  length?: number;
  text?: string;
}

/** Light and weather at a point through the stage (0 = start, 1 = finish). */
export interface Mood {
  at: number;
  top: string;
  horizon: string;
  sun: string;
  sunPower: number;
  ambient: number;
  /** Degrees: 0 = straight ahead, positive = right */
  azimuth: number;
  height: number;
  cloud: number;
  haze: number;
}

export interface Stage {
  zones: Zone[];
  bridges: Bridge[];
  landmarks: LandmarkSpec[];
  moods: Mood[];
  /** Sea or lake: `depth` metres below the road at `at`, drawn only between from..to */
  water?: { at: number; depth: number; from: number; to: number };
  backdrop: { ridge: string; height: number; gaps: number; fuji?: boolean };
  blueLine?: boolean;
  finishJp: string;
}

const side = (r30: number, r120: number, r500: number, rough: number, o: Partial<Side> = {}): Side => ({
  rise: [r30, r120, r500],
  rough,
  water: 0,
  shore: 20,
  river: 0,
  ...o,
});
const sea = (shore: number, r30 = -1) => side(r30, 0, 0, 3, { water: 1, shore });
const river = () => side(-1, 8, 110, 14, { river: 1 });

const grass: Scatter[] = [
  { prop: 'grass', per100: 1500, near: 5, far: 26, scale: [0.6, 1.4] },
  { prop: 'bush', per100: 10, near: 8, far: 28, scale: [0.6, 1.4] },
  { prop: 'rock', per100: 3, near: 7, far: 30, scale: [0.4, 1.3] },
];
const mixedWoods: Scatter[] = [
  ...grass,
  { prop: 'broadleaf', per100: 62, near: 11, far: 130, scale: [0.8, 1.5] },
  { prop: 'pine', per100: 14, near: 10, far: 90, scale: [0.8, 1.4] },
];
const cedars: Scatter[] = [
  ...grass,
  { prop: 'cedar', per100: 130, near: 9, far: 130, scale: [0.8, 1.5] },
  { prop: 'broadleaf', per100: 12, near: 12, far: 70, scale: [0.7, 1.2] },
  { prop: 'maple', per100: 3, near: 9, far: 20, scale: [0.7, 1.1] },
];
const mountain: Scatter[] = [
  ...grass,
  { prop: 'rock', per100: 14, near: 8, far: 60, scale: [0.6, 3] },
  { prop: 'cedar', per100: 75, near: 11, far: 150, scale: [0.7, 1.3] },
  { prop: 'broadleaf', per100: 16, near: 12, far: 90, scale: [0.6, 1.1] },
];
const coast: Scatter[] = [
  ...grass,
  { prop: 'pine', per100: 10, near: 9, far: 40, scale: [0.7, 1.3] },
  { prop: 'broadleaf', per100: 36, near: 14, far: 130, scale: [0.7, 1.4] },
  { prop: 'palm', per100: 3, near: 6.5, far: 8, scale: [0.8, 1.1] },
];
const bamboo: Scatter[] = [
  { prop: 'grass', per100: 700, near: 5, far: 16, scale: [0.4, 0.9] },
  { prop: 'bamboo', per100: 130, near: 6.2, far: 16, scale: [0.85, 1.25] },
  { prop: 'bamboo', per100: 90, near: 16, far: 55, scale: [0.9, 1.3] },
  { prop: 'bush', per100: 14, near: 5.8, far: 12, scale: [0.4, 0.8] },
  { prop: 'stoneLantern', per100: 2.5, near: 5.2, far: 5.6 },
];
const shrine: Scatter[] = [
  ...grass,
  { prop: 'maple', per100: 20, near: 7.5, far: 45, scale: [0.8, 1.4] },
  { prop: 'cedar', per100: 26, near: 14, far: 90, scale: [0.9, 1.5] },
  { prop: 'sakura', per100: 5, near: 8, far: 24, scale: [0.8, 1.2] },
  { prop: 'stoneLantern', per100: 8, near: 5.2, far: 5.8 },
];
const townGreens: Scatter[] = [
  { prop: 'bush', per100: 6, near: 6.6, far: 8, scale: [0.4, 0.7] },
  { prop: 'sakura', per100: 4, near: 7, far: 8, scale: [0.6, 0.8] },
  { prop: 'broadleaf', per100: 20, near: 32, far: 140, scale: [0.7, 1.3] },
  { prop: 'house', per100: 12, near: 28, far: 90, scale: [0.9, 1.1] },
  { prop: 'vending', per100: 1.5, near: 6.2, far: 6.4 },
];
const riverside: Scatter[] = [
  ...grass,
  { prop: 'sakura', per100: 10, near: 7, far: 11, scale: [0.9, 1.4], side: 1 },
  { prop: 'maple', per100: 14, near: 8, far: 50, scale: [0.8, 1.3] },
  { prop: 'broadleaf', per100: 26, near: 14, far: 130, scale: [0.8, 1.4] },
];
const susuki: Scatter[] = [
  { prop: 'susuki', per100: 420, near: 5.8, far: 34, scale: [0.8, 1.5] },
  { prop: 'grass', per100: 80, near: 5.6, far: 12 },
  { prop: 'cedar', per100: 12, near: 60, far: 150, scale: [0.9, 1.4] },
];

const zone = (
  bend: number,
  wave: number,
  left: Side,
  right: Side,
  ground: Ground,
  scatter: Scatter[],
  o: Partial<Zone> = {}
): Zone => ({ bend, wave, left, right, ground, scatter, rows: [], guard: 'none', drift: 'none', ...o });

const machiya: Row[] = [{ props: ['machiya', 'machiya', 'shop'], spacing: 8.6, lat: 11 }];
const suburb: Row[] = [{ props: ['house', 'machiya', 'house', 'shop'], spacing: 13, lat: 12.5 }];

const STAGES: Record<RouteId, Stage> = {
  shimanami: {
    finishJp: '今治',
    blueLine: true,
    backdrop: { ridge: '#3d6480', height: 0.055, gaps: 0.45 },
    water: { at: 0, depth: 4.5, from: -400, to: 1e9 },
    zones: [
      zone(0.28, 420, side(1, 16, 70, 8), sea(24), 'town', townGreens, {
        rows: [{ ...suburb[0], side: -1 }],
        poles: true,
      }),
      zone(0.5, 340, side(5, 28, 90, 12), sea(16), 'grass', mixedWoods, { guard: 'right' }),
      zone(0.12, 700, sea(10), sea(10), 'grass', coast),
      zone(0.8, 310, side(5, 30, 80, 8), sea(30, -3), 'grass', [
        ...grass,
        { prop: 'mikan', per100: 62, near: 8, far: 60, scale: [0.8, 1.2] },
        { prop: 'broadleaf', per100: 14, near: 60, far: 140, scale: [0.8, 1.4] },
      ], { guard: 'right' }),
      zone(0.5, 380, side(1, 14, 80, 10), sea(10), 'grass', coast, { guard: 'right', poles: true }),
      zone(0.16, 620, sea(12), sea(12), 'grass', mixedWoods),
      zone(0.85, 320, side(6, 30, 90, 12), sea(18, -2), 'grass', mixedWoods, { guard: 'right' }),
      zone(0.14, 640, sea(12), sea(12), 'grass', coast),
      zone(0.35, 420, side(0.5, 7, 70, 6), sea(44), 'town', townGreens, { rows: suburb, poles: true, drift: 'petal' }),
    ],
    bridges: [
      { from: 960, to: 1850, style: 'steel', floor: 'sea' },
      { from: 3270, to: 3870, style: 'steel', floor: 'sea' },
      { from: 4640, to: 5260, style: 'steel', floor: 'sea' },
    ],
    landmarks: [
      { type: 'ferry', at: 110, lat: 62, float: true },
      { type: 'pagoda', at: 330, lat: -46, pad: 14, up: 9 },
      { type: 'ferry', at: 520, lat: 210, float: true },
      { type: 'suspension', at: 960, length: 890 },
      { type: 'islands', at: 1400 },
      { type: 'lighthouse', at: 2230, lat: 34, pad: 8, up: -3 },
      { type: 'lemon', at: 2720, lat: 8.5, pad: 5, up: 0 },
      { type: 'islands', at: 2900 },
      { type: 'cablestay', at: 3270, length: 600 },
      { type: 'torii', at: 4110, scale: 1 },
      { type: 'lighthouse', at: 4400, lat: 30, pad: 8, up: -3 },
      { type: 'suspension', at: 4640, length: 620 },
      { type: 'islands', at: 5000 },
      { type: 'castle', at: 5860, lat: -66, pad: 34, up: 7, scale: 1.1 },
    ],
    moods: [
      { at: 0, top: '#2f7fc4', horizon: '#ffd9b8', sun: '#ffd2a0', sunPower: 2.9, ambient: 2.3, azimuth: 60, height: 14, cloud: 0.45, haze: 1.15 },
      { at: 0.3, top: '#1f6fc4', horizon: '#cfe6f3', sun: '#fff1da', sunPower: 3.1, ambient: 1.7, azimuth: 70, height: 38, cloud: 0.42, haze: 0.8 },
      { at: 0.7, top: '#1b66bd', horizon: '#c5e1f2', sun: '#fff4e2', sunPower: 3.2, ambient: 1.7, azimuth: 100, height: 48, cloud: 0.5, haze: 0.75 },
      { at: 1, top: '#2a6cb5', horizon: '#ffe0b4', sun: '#ffd79c', sunPower: 3.1, ambient: 2, azimuth: 55, height: 24, cloud: 0.5, haze: 0.9 },
    ],
  },

  hakone: {
    finishJp: '御殿場',
    backdrop: { ridge: '#48607a', height: 0.11, gaps: 0, fuji: true },
    water: { at: 5440, depth: 5, from: 3300, to: 7500 },
    zones: [
      zone(0.28, 420, side(1, 12, 110, 8), side(0, 8, 90, 8), 'town', townGreens, { rows: suburb, poles: true }),
      zone(0.8, 290, side(9, 48, 170, 20), side(-4, -8, 90, 14), 'forest', cedars, { guard: 'right' }),
      zone(1.3, 230, side(13, 62, 190, 24), side(-9, -30, 60, 18), 'forest', cedars, { guard: 'right' }),
      zone(0.7, 300, side(5, 30, 150, 14), side(-3, -10, 90, 12), 'forest', [
        ...cedars,
        { prop: 'maple', per100: 14, near: 8, far: 30, scale: [0.8, 1.3] },
      ], { guard: 'right', drift: 'leaf' }),
      zone(1.25, 250, side(12, 55, 160, 26), side(-8, -28, 50, 20), 'rock', mountain, { guard: 'right' }),
      zone(0.85, 300, side(5, 20, 50, 12), side(-7, -34, -30, 14), 'rock', [
        ...grass,
        { prop: 'rock', per100: 12, near: 8, far: 50, scale: [0.6, 2.4] },
        { prop: 'pine', per100: 14, near: 12, far: 80, scale: [0.6, 1] },
        { prop: 'susuki', per100: 60, near: 6, far: 24 },
      ], { guard: 'right' }),
      zone(0.9, 290, side(9, 44, 120, 18), sea(34, -5), 'forest', cedars, { guard: 'right' }),
      zone(0.35, 400, side(3, 24, 120, 14), sea(24, -2), 'moss', shrine, { drift: 'leaf' }),
      zone(0.55, 340, side(2, 24, 130, 14), sea(9), 'grass', [
        ...coast.filter((c) => c.prop !== 'palm'),
        { prop: 'maple', per100: 10, near: 7.5, far: 24, scale: [0.8, 1.2] },
      ], { guard: 'right' }),
      zone(1.2, 250, side(11, 50, 140, 22), side(-8, -30, 20, 18), 'rock', mountain, { guard: 'right' }),
      zone(0.8, 320, side(4, 10, 20, 12), side(-5, -26, -30, 14), 'rock', [
        ...grass,
        { prop: 'rock', per100: 14, near: 8, far: 60, scale: [0.6, 2.6] },
        { prop: 'pine', per100: 9, near: 14, far: 80, scale: [0.5, 0.9] },
      ], { guard: 'right' }),
      zone(0.95, 300, side(2, 14, 100, 9), side(-1, -6, 70, 9), 'susuki', susuki),
      zone(0.55, 400, side(2, 16, 90, 12), side(0, 8, 90, 12), 'moss', [
        ...grass,
        { prop: 'cedar', per100: 100, near: 7, far: 90, scale: [1.2, 1.9] },
      ]),
      zone(0.75, 320, side(3, 14, 60, 9), side(-3, -12, 10, 9), 'grass', [
        ...grass,
        { prop: 'sakura', per100: 14, near: 8, far: 30, scale: [0.9, 1.4] },
        { prop: 'broadleaf', per100: 14, near: 20, far: 120, scale: [0.8, 1.3] },
      ], { guard: 'right', drift: 'petal' }),
      zone(0.75, 310, side(8, 40, 130, 18), side(-4, 6, 110, 14), 'forest', cedars),
      zone(0.35, 420, side(0, 5, 60, 5), side(0, 4, 50, 5), 'town', townGreens, { rows: suburb, poles: true, drift: 'petal' }),
    ],
    bridges: [{ from: 11760, to: 11900, style: 'red', floor: 17 }],
    landmarks: [
      { type: 'castle', at: 250, lat: -68, pad: 34, up: 8 },
      { type: 'ryokan', at: 640, lat: 26, pad: 20, up: 0 },
      { type: 'ryokan', at: 2020, lat: -30, pad: 20, up: 3 },
      { type: 'steam', at: 2700, lat: -26, pad: 14, up: 5 },
      { type: 'steam', at: 2860, lat: 24, pad: 12, up: -3 },
      { type: 'steam', at: 3040, lat: -24, pad: 12, up: 4 },
      { type: 'summit', at: 3760, text: '箱根峠' },
      { type: 'pirateShip', at: 4950, lat: 150, float: true },
      { type: 'torii', at: 4760, scale: 1.25 },
      { type: 'waterTorii', at: 5180, lat: 58, float: true },
      { type: 'temple', at: 5060, lat: -34, pad: 24, up: 5 },
      { type: 'pirateShip', at: 6200, lat: 105, float: true },
      { type: 'ropeway', at: 7450, length: 900 },
      { type: 'summit', at: 8460, text: '駒ヶ岳' },
      { type: 'teahouse', at: 9900, lat: -16, pad: 12, up: 0.3 },
      { type: 'pagoda', at: 11380, lat: 30, pad: 16, up: 2, scale: 1.25 },
    ],
    moods: [
      { at: 0, top: '#4a6fae', horizon: '#ffcfb0', sun: '#ffbd86', sunPower: 2.8, ambient: 2.5, azimuth: 75, height: 11, cloud: 0.4, haze: 1.2 },
      { at: 0.22, top: '#3a78bd', horizon: '#dbe6ea', sun: '#ffeccf', sunPower: 2.9, ambient: 1.6, azimuth: 80, height: 30, cloud: 0.5, haze: 1.1 },
      { at: 0.45, top: '#1f67b8', horizon: '#cbe2ef', sun: '#fff3df', sunPower: 3.1, ambient: 1.7, azimuth: 95, height: 46, cloud: 0.42, haze: 0.8 },
      { at: 0.75, top: '#2c69b0', horizon: '#f6ddbd', sun: '#ffdda6', sunPower: 3.1, ambient: 2, azimuth: 70, height: 26, cloud: 0.42, haze: 0.9 },
      { at: 1, top: '#465a9c', horizon: '#ffc4a0', sun: '#ffb880', sunPower: 3.3, ambient: 3, azimuth: 62, height: 11, cloud: 0.45, haze: 0.9 },
    ],
  },

  kyoto: {
    finishJp: '宇治',
    backdrop: { ridge: '#4d6b66', height: 0.075, gaps: 0 },
    zones: [
      zone(0.25, 420, side(0, 4, 90, 8), side(0, 6, 110, 8), 'town', townGreens, { rows: machiya, drift: 'petal' }),
      zone(0.65, 290, side(1, 7, 60, 5), side(1, 5, 60, 5), 'moss', bamboo, { drift: 'leaf' }),
      zone(0.6, 330, side(4, 26, 110, 12), river(), 'grass', riverside, { drift: 'petal', guard: 'right' }),
      zone(0.7, 280, side(4, 28, 120, 12), side(-1, 4, 70, 9), 'moss', shrine, { drift: 'leaf' }),
      zone(0.4, 330, side(0, 3, 70, 5), side(0, 2, 50, 5), 'town', townGreens, { rows: machiya, drift: 'petal' }),
      zone(0.85, 280, side(3, 16, 90, 8), side(-1, 1, 60, 8), 'moss', bamboo, { drift: 'leaf' }),
      zone(0.4, 380, side(3, 22, 120, 12), side(1, 12, 90, 12), 'moss', shrine, { drift: 'leaf' }),
      zone(0.6, 320, side(2, 14, 100, 10), side(0, 8, 90, 10), 'moss', [
        ...shrine,
        { prop: 'maple', per100: 26, near: 7, far: 40, scale: [0.9, 1.5] },
      ], { drift: 'leaf' }),
      zone(0.7, 330, side(5, 30, 120, 14), river(), 'forest', riverside, { guard: 'right', drift: 'leaf' }),
      zone(0.6, 300, side(1, 8, 80, 6), side(1, 6, 70, 6), 'moss', bamboo, { drift: 'leaf' }),
      zone(0.3, 420, side(0, 4, 80, 5), side(0, 4, 80, 5), 'town', townGreens, { rows: machiya, drift: 'petal' }),
    ],
    bridges: [
      { from: 60, to: 230, style: 'wood', floor: 6 },
      { from: 6080, to: 6190, style: 'red', floor: 8 },
    ],
    landmarks: [
      { type: 'pagoda', at: 2140, lat: 30, pad: 15, up: 1 },
      { type: 'temple', at: 2420, lat: -34, pad: 26, up: 6, scale: 1.15 },
      { type: 'torii', at: 1960, scale: 0.9 },
      { type: 'pagoda', at: 2900, lat: -27, pad: 13, up: 0, scale: 0.9 },
      { type: 'teahouse', at: 3560, lat: 15, pad: 11, up: 0 },
      { type: 'torii', at: 4070, scale: 1.25 },
      { type: 'toriiTunnel', at: 4180, length: 260 },
      { type: 'temple', at: 4600, lat: -32, pad: 24, up: 4 },
      { type: 'sanmon', at: 5080 },
      { type: 'pagoda', at: 5400, lat: 34, pad: 15, up: 2 },
      { type: 'phoenix', at: 6800, lat: 44, pad: 40, up: 0 },
    ],
    moods: [
      { at: 0, top: '#2e79b8', horizon: '#dcebe9', sun: '#fff0d4', sunPower: 3.1, ambient: 2, azimuth: 85, height: 40, cloud: 0.4, haze: 0.85 },
      { at: 0.45, top: '#3474b0', horizon: '#f7e4c3', sun: '#ffe2b0', sunPower: 3.1, ambient: 2, azimuth: 70, height: 27, cloud: 0.45, haze: 0.95 },
      { at: 0.75, top: '#4a62a2', horizon: '#ffc795', sun: '#ffb877', sunPower: 3.2, ambient: 2.3, azimuth: 55, height: 14, cloud: 0.5, haze: 1 },
      { at: 1, top: '#4a5a94', horizon: '#ffb48c', sun: '#ffa56e', sunPower: 3.4, ambient: 3.6, azimuth: 40, height: 8, cloud: 0.55, haze: 1 },
    ],
  },
};

/** Reasonable scenery for segments added to a route without a matching zone above. */
function defaultZone(scenery: RouteSegment['scenery']): Zone {
  const gentle = side(1, 12, 80, 8);
  switch (scenery) {
    case 'bamboo':
      return zone(0.6, 300, gentle, gentle, 'moss', bamboo, { drift: 'leaf' });
    case 'shrine':
      return zone(0.5, 320, gentle, gentle, 'moss', shrine, { drift: 'leaf' });
    case 'town':
      return zone(0.3, 420, gentle, gentle, 'town', townGreens, { rows: suburb, poles: true });
    case 'mountain':
      return zone(1.1, 250, side(12, 55, 160, 22), side(-8, -28, 40, 18), 'rock', mountain, { guard: 'right' });
    case 'forest':
      return zone(0.75, 300, side(8, 40, 140, 16), side(-3, -6, 80, 14), 'forest', cedars);
    default:
      return zone(0.5, 360, gentle, gentle, 'grass', coast);
  }
}

export function getStage(route: JapanRoute): Stage {
  const stage = STAGES[route.id];
  return { ...stage, zones: route.segments.map((seg, i) => stage.zones[i] ?? defaultZone(seg.scenery)) };
}
