import type { JapanRoute, RouteSegment } from '../types/game';

export const JAPAN_ROUTES: JapanRoute[] = [
  {
    id: 'shimanami',
    nameEn: 'Shimanami Kaido',
    nameJp: 'しまなみ海道',
    region: 'Hiroshima → Ehime (Seto Inland Sea)',
    description:
      'Island-hop across sweeping suspension bridges over the Seto Inland Sea. Rolling bridge approaches with fast coastal descents.',
    totalDistanceMeters: 6000,
    quizIntervalMeters: 400,
    skyTop: '#0ea5e9',
    skyBottom: '#bae6fd',
    accentColor: '#0284c7',
    segments: [
      { startMeters: 0, endMeters: 600, gradePercent: 0.5, landmark: 'Onomichi Ferry Pier (尾道港)', scenery: 'town' },
      { startMeters: 600, endMeters: 1300, gradePercent: 4.5, landmark: 'Innoshima Bridge Approach (因島大橋)', scenery: 'bridge' },
      { startMeters: 1300, endMeters: 1900, gradePercent: 1.0, landmark: 'Innoshima Bridge Deck', scenery: 'bridge' },
      { startMeters: 1900, endMeters: 2500, gradePercent: -4.0, landmark: 'Citrus Grove Descent (みかん畑)', scenery: 'coast' },
      { startMeters: 2500, endMeters: 3100, gradePercent: 0.0, landmark: 'Setoda Coastal Road', scenery: 'coast' },
      { startMeters: 3100, endMeters: 3900, gradePercent: 6.0, landmark: 'Tatara Bridge Climb (多々羅大橋)', scenery: 'bridge' },
      { startMeters: 3900, endMeters: 4500, gradePercent: -4.5, landmark: 'Omishima Island Descent', scenery: 'coast' },
      { startMeters: 4500, endMeters: 5300, gradePercent: 3.5, landmark: 'Kurushima Strait Overlook', scenery: 'bridge' },
      { startMeters: 5300, endMeters: 6000, gradePercent: -1.5, landmark: 'Imabari Finish Gate (今治)', scenery: 'town' },
    ],
  },
  {
    id: 'hakone',
    nameEn: 'Hakone Touge',
    nameJp: '箱根峠・富士山ビュー',
    region: 'Kanagawa (Mt. Fuji Foothills)',
    description:
      'Tackle Japan’s iconic mountain pass with steep switchbacks, cedar forests, and a dramatic descent toward Lake Ashi.',
    totalDistanceMeters: 12900,
    quizIntervalMeters: 600,
    skyTop: '#1e3a8a',
    skyBottom: '#fbcfe8',
    accentColor: '#e11d48',
    segments: [
      { startMeters: 0, endMeters: 500, gradePercent: 2.0, landmark: 'Odawara Gate (小田原)', scenery: 'town' },
      { startMeters: 500, endMeters: 1200, gradePercent: 6.5, landmark: 'Hakone-Yumoto Climb (箱根湯本)', scenery: 'forest' },
      { startMeters: 1200, endMeters: 1800, gradePercent: 8.5, landmark: 'Nanamagari Switchbacks (七曲り)', scenery: 'mountain' },
      { startMeters: 1800, endMeters: 2300, gradePercent: 3.0, landmark: 'Miyanoshita Terrace (宮ノ下)', scenery: 'forest' },
      { startMeters: 2300, endMeters: 3200, gradePercent: 9.5, landmark: 'Kowakidani Steep Pitch (小涌谷)', scenery: 'mountain' },
      { startMeters: 3200, endMeters: 3800, gradePercent: 5.0, landmark: 'Hakone Summit (箱根峠)', scenery: 'mountain' },
      { startMeters: 3800,  endMeters: 4600,  gradePercent: -5.5, landmark: 'Lake Ashi Descent (芦ノ湖)',              scenery: 'forest'   },
      { startMeters: 4600,  endMeters: 5400,  gradePercent: -1.0, landmark: 'Hakone Shrine Torii (箱根神社)',          scenery: 'shrine'   },
      { startMeters: 5400,  endMeters: 6800,  gradePercent:  0.5, landmark: 'Lake Ashi Shoreline (芦ノ湖畔)',          scenery: 'coast'    },
      { startMeters: 6800,  endMeters: 7700,  gradePercent:  7.5, landmark: 'Hakone Skyline Climb (箱根スカイライン)', scenery: 'mountain' },
      { startMeters: 7700,  endMeters: 8500,  gradePercent:  4.0, landmark: 'Komagatake Ridge (駒ヶ岳尾根)',           scenery: 'mountain' },
      { startMeters: 8500,  endMeters: 9400,  gradePercent: -6.5, landmark: 'Sengokuhara Descent (仙石原)',            scenery: 'forest'   },
      { startMeters: 9400,  endMeters: 10600, gradePercent: -3.5, landmark: 'Gotemba Cedar Forest (御殿場杉林)',        scenery: 'forest'   },
      { startMeters: 10600, endMeters: 11500, gradePercent:  2.5, landmark: 'Fuji View Rise (富士山眺望)',              scenery: 'mountain' },
      { startMeters: 11500, endMeters: 12200, gradePercent: -1.5, landmark: 'Ashigara Valley Roll (足柄峡)',            scenery: 'forest'   },
      { startMeters: 12200, endMeters: 12900, gradePercent:  0.0, landmark: 'Gotemba Finish Gate (御殿場)',             scenery: 'town'     },
    ],
  },
  {
    id: 'kyoto',
    nameEn: 'Kyoto Bamboo & Shrines',
    nameJp: '京都・嵐山〜伏見',
    region: 'Kyoto Prefecture',
    description:
      'Glide past Arashiyama’s towering bamboo groves, Katsura River flats, and rolling temple hills to Fushimi Inari.',
    totalDistanceMeters: 7500,
    quizIntervalMeters: 550,
    skyTop: '#0f766e',
    skyBottom: '#fde68a',
    accentColor: '#0d9488',
    segments: [
      { startMeters: 0, endMeters: 600, gradePercent: 0.0, landmark: 'Togetsukyo Bridge (渡月橋)', scenery: 'town' },
      { startMeters: 600, endMeters: 1300, gradePercent: 3.0, landmark: 'Arashiyama Bamboo Grove (竹林の小径)', scenery: 'bamboo' },
      { startMeters: 1300, endMeters: 1900, gradePercent: -2.5, landmark: 'Katsura Riverbank (桂川)', scenery: 'forest' },
      { startMeters: 1900, endMeters: 2600, gradePercent: 5.0, landmark: 'Kiyomizu Foothill (清水坂)', scenery: 'shrine' },
      { startMeters: 2600, endMeters: 3200, gradePercent: -3.5, landmark: 'Gion Descent (祇園)', scenery: 'town' },
      { startMeters: 3200, endMeters: 4000, gradePercent: 4.0, landmark: 'Higashiyama Ridge (東山)', scenery: 'bamboo' },
      { startMeters: 4000,  endMeters: 4800,  gradePercent: -1.0, landmark: 'Fushimi Inari Taisha (伏見稲荷)',    scenery: 'shrine' },
      { startMeters: 4800,  endMeters: 5600,  gradePercent:  2.5, landmark: 'Tofukuji Temple Rise (東福寺)',       scenery: 'shrine' },
      { startMeters: 5600,  endMeters: 6300,  gradePercent: -2.0, landmark: 'Uji River Descent (宇治川)',          scenery: 'forest' },
      { startMeters: 6300,  endMeters: 6900,  gradePercent:  3.5, landmark: 'Byodoin Approach (平等院参道)',        scenery: 'bamboo' },
      { startMeters: 6900,  endMeters: 7500,  gradePercent:  0.0, landmark: 'Uji Finish Gate (宇治)',              scenery: 'town'   },
    ],
  },
];

export function getSegmentAtDistance(route: JapanRoute, meters: number): RouteSegment {
  const clamped = Math.max(0, Math.min(route.totalDistanceMeters - 0.1, meters));
  return (
    route.segments.find((s) => clamped >= s.startMeters && clamped < s.endMeters) ??
    route.segments[route.segments.length - 1]
  );
}

/**
 * Smoothly transitions road grade over `transitionMeters` (default 100m) when
 * entering a new segment so uphill/downhill changes feel gradual rather than jarring.
 */
export function getSmoothedGradeAtDistance(
  route: JapanRoute,
  meters: number,
  transitionMeters = 100
): number {
  const clamped = Math.max(0, Math.min(route.totalDistanceMeters - 0.1, meters));
  const idx = route.segments.findIndex((s) => clamped >= s.startMeters && clamped < s.endMeters);
  const segIdx = idx === -1 ? route.segments.length - 1 : idx;
  const seg = route.segments[segIdx];

  if (segIdx === 0) return seg.gradePercent;

  const prevSeg = route.segments[segIdx - 1];
  const distIntoSeg = clamped - seg.startMeters;
  const segLen = Math.max(1, seg.endMeters - seg.startMeters);
  const rampLen = Math.min(transitionMeters, segLen);

  if (distIntoSeg >= rampLen) {
    return seg.gradePercent;
  }

  const t = distIntoSeg / rampLen;
  // Smoothstep easing for natural gradient transition
  const smoothT = t * t * (3 - 2 * t);
  return prevSeg.gradePercent + (seg.gradePercent - prevSeg.gradePercent) * smoothT;
}

export interface ElevationPoint {
  distanceMeters: number;
  elevationMeters: number;
  gradePercent: number;
}

export function getRouteElevationProfile(route: JapanRoute): ElevationPoint[] {
  const points: ElevationPoint[] = [{ distanceMeters: 0, elevationMeters: 0, gradePercent: route.segments[0]?.gradePercent ?? 0 }];
  let currentElev = 0;
  for (const seg of route.segments) {
    const len = seg.endMeters - seg.startMeters;
    currentElev += (len * seg.gradePercent) / 100;
    points.push({
      distanceMeters: seg.endMeters,
      elevationMeters: currentElev,
      gradePercent: seg.gradePercent,
    });
  }
  return points;
}
