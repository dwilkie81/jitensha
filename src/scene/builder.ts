import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from './noise';
import { CELL, type Cell } from './textures';

type V3 = [number, number, number];

export interface PartOptions {
  at?: V3;
  rot?: V3;
  scale?: V3;
  cell?: Cell;
  /** Unlit and always bright: lanterns, lit windows */
  glow?: boolean;
}

export interface BuiltGeometry {
  body: THREE.BufferGeometry;
  glow: THREE.BufferGeometry | null;
}

const m4 = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();

/** Collects coloured, atlas-mapped shapes and merges them into one geometry per prop. */
export class Builder {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly glowParts: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, color: string, o: PartOptions = {}): this {
    const g = source.index ? source.toNonIndexed() : source;
    const cell = o.cell ?? CELL.plain;
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors.set([c.r, c.g, c.b], i * 3);
      // Canvas rows run downwards and the atlas is uploaded unflipped
      uv.setXY(
        i,
        ((cell % 4) + 0.015 + uv.getX(i) * 0.97) / 4,
        (Math.floor(cell / 4) + 0.015 + (1 - uv.getY(i)) * 0.97) / 4
      );
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    quat.setFromEuler(euler.set(...(o.rot ?? [0, 0, 0])));
    g.applyMatrix4(
      m4.compose(new THREE.Vector3(...(o.at ?? [0, 0, 0])), quat, new THREE.Vector3(...(o.scale ?? [1, 1, 1])))
    );
    (o.glow ? this.glowParts : this.parts).push(g);
    return this;
  }

  box(w: number, h: number, d: number, at: V3, color: string, cell?: Cell, rot?: V3): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { at, cell, rot });
  }

  /** Box whose `at` is the middle of its base */
  block(w: number, h: number, d: number, at: V3, color: string, cell?: Cell): this {
    return this.box(w, h, d, [at[0], at[1] + h / 2, at[2]], color, cell);
  }

  /** Cylinder standing on `at` */
  post(r0: number, r1: number, h: number, at: V3, color: string, cell?: Cell, sides = 8): this {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, sides), color, {
      at: [at[0], at[1] + h / 2, at[2]],
      cell,
    });
  }

  /** Straight round bar between two points */
  bar(a: V3, b: V3, r: number, color: string, sides = 5): this {
    const va = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(va);
    const g = new THREE.CylinderGeometry(r, r, dir.length(), sides, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    const mid = va.addScaledVector(dir, 0.5);
    return this.add(g, color, { at: [mid.x, mid.y, mid.z] });
  }

  /**
   * Japanese hipped roof with upswept eaves. `ridge` is the ridge length;
   * 0 gives a pyramid as used on pagodas and castle tops.
   */
  roof(w: number, d: number, h: number, ridge: number, at: V3, color: string, lift = 0.35): this {
    const rows = 4;
    const pos: number[] = [];
    const uv: number[] = [];
    const ring = (t: number): V3[] => {
      // Concave slope: shallow at the eaves, steep at the ridge
      const y = h * Math.pow(t, 1.45);
      const hw = (w / 2) * (1 - t) + (ridge / 2) * t;
      const hd = (d / 2) * (1 - t);
      const up = lift * (1 - t) * (1 - t);
      return [
        [-hw, y + up, hd],
        [0, y, hd],
        [hw, y + up, hd],
        [hw, y, 0],
        [hw, y + up, -hd],
        [0, y, -hd],
        [-hw, y + up, -hd],
        [-hw, y, 0],
      ];
    };
    for (let r = 0; r < rows; r++) {
      const a = ring(r / rows);
      const b = ring((r + 1) / rows);
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const u0 = (i % 2) / 2;
        const v0 = r / rows;
        const v1 = (r + 1) / rows;
        pos.push(...a[i], ...a[j], ...b[j], ...a[i], ...b[j], ...b[i]);
        uv.push(u0, v0, u0 + 0.5, v0, u0 + 0.5, v1, u0, v0, u0 + 0.5, v1, u0, v1);
      }
    }
    // Dark soffit so the eaves read as thick from below
    const e = ring(0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      pos.push(...e[j], ...e[i], 0, 0.02, 0);
      uv.push(0, 0, 0.02, 0, 0, 0.02);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    this.add(g, color, { at, cell: CELL.tile });
    if (ridge > 0) this.box(ridge + 0.3, 0.28, 0.34, [at[0], at[1] + h + 0.08, at[2]], '#3a4048');
    return this;
  }

  /** Simple gabled roof with the ridge running along x */
  gable(w: number, d: number, h: number, at: V3, color: string, wall: string): this {
    const slope = Math.hypot(d / 2, h);
    const a = Math.atan2(h, d / 2);
    for (const s of [1, -1]) {
      this.add(new THREE.BoxGeometry(w, 0.14, slope), color, {
        at: [at[0], at[1] + h / 2, at[2] + (s * d) / 4],
        rot: [s * a, 0, 0],
        cell: CELL.tile,
      });
      const tri = new THREE.BufferGeometry();
      const x = (s * (w - 0.9)) / 2;
      const hd = d / 2 - 0.5;
      const p = [x, 0, s * hd, x, 0, -s * hd, x, h - 0.12, 0];
      tri.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0.4, 1, 0.4, 0.5, 0.6], 2));
      tri.computeVertexNormals();
      this.add(tri, wall, { at, cell: CELL.plaster });
    }
    return this.box(w + 0.1, 0.26, 0.32, [at[0], at[1] + h + 0.08, at[2]], '#3a4048');
  }

  /** One textured leaf card, lit as if it were part of a rounded crown. */
  card(w: number, h: number, at: V3, rot: V3, color: string, cell: Cell, crown: V3, shade = 1): this {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    this.add(g, color, { at, rot, cell });
    const normal = g.attributes.normal as THREE.BufferAttribute;
    const position = g.attributes.position as THREE.BufferAttribute;
    const col = g.attributes.color as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < normal.count; i++) {
      v.fromBufferAttribute(position, i).sub(new THREE.Vector3(...crown)).normalize();
      v.y += 0.35;
      v.normalize();
      normal.setXYZ(i, v.x, v.y, v.z);
      const k = shade * (0.62 + 0.38 * Math.max(0, v.y));
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
    }
    return this;
  }

  /** Rounded clump of foliage */
  crown(at: V3, r: number, squash: number, count: number, size: number, color: string, cell: Cell, rng: Rng): this {
    this.add(new THREE.IcosahedronGeometry(r * 0.72, 0), '#' + new THREE.Color(color).multiplyScalar(0.3).getHexString(), {
      at,
      scale: [1, squash, 1],
    });
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const a = i * 2.39996 + rng() * 0.5;
      const ring = Math.sqrt(1 - y * y);
      const k = r * (0.68 + rng() * 0.3);
      const p: V3 = [at[0] + Math.cos(a) * ring * k, at[1] + y * k * squash, at[2] + Math.sin(a) * ring * k];
      this.card(size, size, p, [(rng() - 0.5) * 1.3 - y * 0.8, Math.PI / 2 - a + (rng() - 0.5), rng() * 6.3], color, cell, [
        at[0],
        at[1] - r * 0.2,
        at[2],
      ]);
    }
    return this;
  }

  build(): BuiltGeometry {
    const body = mergeGeometries(this.parts)!;
    const glow = this.glowParts.length ? mergeGeometries(this.glowParts) : null;
    return { body, glow };
  }
}
