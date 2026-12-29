import * as THREE from 'three';
import { fbm, makeRng, type Rng } from './noise';

/** Cells of the 4x4 prop atlas. Everything standing beside the road shares this one texture. */
export const CELL = {
  leaf: 0,
  needle: 1,
  bambooLeaf: 2,
  blossom: 3,
  grass: 4,
  susuki: 5,
  bark: 6,
  plain: 7,
  tile: 8,
  planks: 9,
  stone: 10,
  windows: 11,
  plaster: 12,
  maple: 13,
  lattice: 14,
  palm: 15,
} as const;
export type Cell = (typeof CELL)[keyof typeof CELL];

const CELL_PX = 512;

const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;

function paintCells(ctx: CanvasRenderingContext2D, rng: Rng) {
  const S = CELL_PX;
  const inCell = (cell: Cell, draw: () => void) => {
    ctx.save();
    ctx.translate((cell % 4) * S, Math.floor(cell / 4) * S);
    ctx.beginPath();
    ctx.rect(2, 2, S - 4, S - 4);
    ctx.clip();
    draw();
    ctx.restore();
  };
  const blob = (n: number, len: number, wid: number, dark: number, light: number, reach = 0.44) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * S * reach * (0.82 + 0.18 * Math.sin(a * 5 + 1));
      ctx.save();
      ctx.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
      ctx.rotate(rng() * Math.PI * 2);
      ctx.fillStyle = grey(dark + (light - dark) * (i / n) * (0.7 + rng() * 0.3));
      ctx.beginPath();
      ctx.ellipse(0, 0, len * (0.7 + rng() * 0.6), wid * (0.7 + rng() * 0.6), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  inCell(CELL.leaf, () => blob(1500, 13, 6, 80, 250));
  inCell(CELL.blossom, () => blob(1200, 9, 8, 165, 255));
  inCell(CELL.maple, () => {
    for (let i = 0; i < 900; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * S * 0.44;
      ctx.save();
      ctx.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * 0.8);
      ctx.rotate(rng() * 6.3);
      ctx.fillStyle = grey(110 + 140 * (i / 900));
      for (let k = -2; k <= 2; k++) {
        ctx.save();
        ctx.rotate(k * 0.6);
        ctx.beginPath();
        ctx.ellipse(0, -8, 3, 10.5 - Math.abs(k) * 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  });
  // Conifer bough: grows from the left edge to the right
  inCell(CELL.needle, () => {
    ctx.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < 84; i++) {
        const t = i / 84;
        const spread = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * S * 0.42 + 14;
        for (const dir of [-1, 1]) {
          const x0 = t * S * 0.95 + rng() * 10;
          const len = spread * (0.3 + rng() * 0.85);
          ctx.strokeStyle = grey(75 + pass * 45 + rng() * 75);
          ctx.lineWidth = 5.5 - pass * 1.2;
          ctx.beginPath();
          ctx.moveTo(x0, S / 2);
          ctx.quadraticCurveTo(x0 + len * 0.35, S / 2 + dir * len * 0.4, x0 + len * 0.42, S / 2 + dir * len);
          ctx.stroke();
        }
      }
    }
  });
  inCell(CELL.bambooLeaf, () => {
    for (let i = 0; i < 230; i++) {
      const x = S * (0.12 + rng() * 0.76);
      const y = S * (0.08 + rng() * 0.6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 2 + (rng() - 0.5) * 1.7);
      ctx.fillStyle = grey(120 + 130 * (i / 230));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(28, -9, 84 + rng() * 34, 0);
      ctx.quadraticCurveTo(28, 9, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  });
  const blades = (n: number, wid: number, plume: boolean) => {
    for (let i = 0; i < n; i++) {
      // Shorter towards the sides so tufts have no visible card edge
      const off = (rng() + rng() - 1) * 0.42;
      const x = S * (0.5 + off);
      const lean = (rng() - 0.5) * S * 0.16 + off * S * 0.12;
      const top = S * (0.06 + Math.abs(off) * 1.35 + rng() * 0.35);
      const g = ctx.createLinearGradient(0, S, 0, top);
      g.addColorStop(0, grey(80));
      g.addColorStop(1, grey(190 + rng() * 60));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - wid, S);
      ctx.quadraticCurveTo(x, S * 0.6, x + lean, top);
      ctx.quadraticCurveTo(x + wid * 1.4, S * 0.6, x + wid, S);
      ctx.fill();
      if (plume && i % 3 === 0) {
        ctx.save();
        ctx.translate(x + lean, top);
        ctx.rotate(lean / S);
        for (let k = 0; k < 26; k++) {
          ctx.fillStyle = grey(225 + rng() * 30);
          ctx.beginPath();
          ctx.ellipse((rng() - 0.5) * 22, k * 4, 9, 4, 0.7 * (k % 2 ? 1 : -1), 0, 7);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  };
  inCell(CELL.grass, () => blades(170, 4.5, false));
  inCell(CELL.susuki, () => blades(80, 3, true));
  inCell(CELL.palm, () => {
    for (let i = 0; i < 44; i++) {
      const t = i / 44;
      const len = Math.sin(Math.min(1, t + 0.15) * Math.PI) * S * 0.4 + 12;
      for (const d of [-1, 1]) {
        ctx.strokeStyle = grey(130 + rng() * 110);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(t * S * 0.92, S / 2);
        ctx.lineTo(t * S * 0.92 + len * 0.5, S / 2 + d * len);
        ctx.stroke();
      }
    }
  });

  const fill = (base: number) => {
    ctx.fillStyle = grey(base);
    ctx.fillRect(0, 0, S, S);
  };
  const speckle = (n: number, spread: number, base: number, w: number, h: number) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = grey(base + (rng() - 0.5) * spread, 0.5);
      ctx.fillRect(rng() * S, rng() * S, w * (0.4 + rng()), h * (0.4 + rng()));
    }
  };
  inCell(CELL.bark, () => {
    fill(205);
    speckle(900, 170, 180, 8, 90);
  });
  inCell(CELL.plain, () => fill(255));
  inCell(CELL.plaster, () => {
    fill(240);
    speckle(700, 40, 236, 50, 40);
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, 'rgba(60,50,40,0.28)');
    g.addColorStop(0.2, 'rgba(60,50,40,0)');
    g.addColorStop(0.8, 'rgba(60,50,40,0)');
    g.addColorStop(1, 'rgba(60,50,40,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  });
  // Kawara roof tiles: round ribs running down the slope with overlapping courses
  inCell(CELL.tile, () => {
    const ribs = 16;
    const p = S / ribs;
    for (let i = 0; i < ribs; i++) {
      const g = ctx.createLinearGradient(i * p, 0, (i + 1) * p, 0);
      g.addColorStop(0, grey(70));
      g.addColorStop(0.35, grey(250));
      g.addColorStop(0.7, grey(170));
      g.addColorStop(1, grey(70));
      ctx.fillStyle = g;
      ctx.fillRect(i * p, 0, p, S);
    }
    for (let y = 0; y < S; y += 32) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, y, S, 5);
    }
  });
  inCell(CELL.planks, () => {
    fill(200);
    speckle(500, 120, 185, 6, 160);
    for (let x = 0; x < S; x += 42) {
      ctx.fillStyle = grey(60, 0.75);
      ctx.fillRect(x, 0, 5, S);
    }
  });
  inCell(CELL.stone, () => {
    fill(120);
    for (let y = 0, r = 0; y < S; y += 64, r++) {
      for (let x = -((r % 2) * 40); x < S; ) {
        const bw = 56 + rng() * 50;
        ctx.fillStyle = grey(165 + rng() * 80);
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, bw - 5, 58, 12);
        ctx.fill();
        x += bw;
      }
    }
    speckle(1500, 120, 170, 8, 8);
  });
  inCell(CELL.windows, () => {
    fill(238);
    speckle(300, 30, 232, 60, 20);
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 3; x++) {
        const px = 34 + x * 160;
        const py = 50 + y * 240;
        ctx.fillStyle = grey(110);
        ctx.fillRect(px - 8, py - 8, 142, 156);
        const g = ctx.createLinearGradient(px, py, px + 126, py + 140);
        g.addColorStop(0, '#9db8c8');
        g.addColorStop(0.5, '#40566a');
        g.addColorStop(1, '#6f8a9c');
        ctx.fillStyle = g;
        ctx.fillRect(px, py, 126, 140);
        ctx.fillStyle = grey(215);
        ctx.fillRect(px + 60, py, 6, 140);
      }
  });
  // Machiya kōshi lattice
  inCell(CELL.lattice, () => {
    for (let x = 0; x < S; x += 26) {
      ctx.fillStyle = grey(190 + rng() * 40);
      ctx.fillRect(x, 0, 13, S);
    }
    for (const y of [0, 170, 340, 494]) {
      ctx.fillStyle = grey(225);
      ctx.fillRect(0, y, S, 18);
    }
  });
}

/** Transparent texels get a mid colour, otherwise mipmaps grow dark fringes around leaves. */
function unfringed(canvas: HTMLCanvasElement): THREE.DataTexture {
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 24) d[i] = d[i + 1] = d[i + 2] = 165;
  }
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer), canvas.width, canvas.height, THREE.RGBAFormat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function makeAtlas(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = CELL_PX * 4;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  paintCells(ctx, makeRng(77));
  return unfringed(c);
}

/** Seamless grey noise. `r` = coarse patches, `g` = fine grain, `b` = medium. */
export function makeNoiseTexture(size = 512): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const rng = makeRng(5);
  const wrap = (x: number, y: number, f: number, o: number) => {
    // Cross-fade the noise with itself one period over so the edges meet
    const u = x / size;
    const v = y / size;
    const n = (a: number, b: number) => fbm(a * f + o, b * f + o, 4);
    return (
      (n(u, v) * (1 - u) + n(u - 1, v) * u) * (1 - v) + (n(u, v - 1) * (1 - u) + n(u - 1, v - 1) * u) * v
    );
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      data[i] = 128 + wrap(x, y, 5, 3) * 170;
      data[i + 1] = 128 + (rng() - 0.5) * 210;
      data[i + 2] = 128 + wrap(x, y, 22, 40) * 190;
      data[i + 3] = 255;
    }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface TextStyle {
  bg: string;
  fg: string;
  border?: string;
  vertical?: boolean;
  sub?: string;
}

/** Sign or banner artwork. `w`/`h` are pixels and should match the sign's proportions. */
export function makeTextTexture(text: string, w: number, h: number, style: TextStyle): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, w, h);
  if (style.border) {
    ctx.strokeStyle = style.border;
    ctx.lineWidth = Math.min(w, h) * 0.05;
    ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, w - ctx.lineWidth * 2, h - ctx.lineWidth * 2);
  }
  ctx.fillStyle = style.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const font = (px: number) => `800 ${px}px "Yu Gothic", "Noto Sans JP", "Hiragino Sans", Meiryo, sans-serif`;
  const fit = (t: string, max: number, room: number) => {
    let px = max;
    ctx.font = font(px);
    while (px > 8 && ctx.measureText(t).width > room) {
      px -= 2;
      ctx.font = font(px);
    }
  };
  if (style.vertical) {
    const chars = [...text];
    const px = Math.min(w * 0.7, (h * 0.88) / chars.length);
    ctx.font = font(px);
    chars.forEach((ch, i) => ctx.fillText(ch, w / 2, h * 0.06 + (h * 0.88 * (i + 0.5)) / chars.length));
  } else {
    const main = style.sub ? h * 0.46 : h * 0.68;
    fit(text, main, w * 0.86);
    ctx.fillText(text, w / 2, style.sub ? h * 0.38 : h * 0.53);
    if (style.sub) {
      fit(style.sub, h * 0.22, w * 0.86);
      ctx.fillText(style.sub, w / 2, h * 0.76);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
