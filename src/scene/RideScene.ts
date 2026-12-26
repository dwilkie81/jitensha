import * as THREE from 'three';
import type { DetourState, JapanRoute } from '../types/game';
import { splitLandmark } from '../utils/landmarks';
import { CHUNK, CLOSE_UP, ChunkFactory } from './chunks';
import { Cockpit } from './cockpit';
import { makeArch, makeBoard, makeCrowd, makeLandmark, type Landmark, type LandmarkContext } from './landmarks';
import { makeMaterials, type Materials } from './materials';
import { clamp, mix } from './noise';
import { RoutePath } from './path';
import { Confetti, Drift } from './particles';
import { makeProps } from './props';
import { Sky } from './sky';
import { getStage, type Stage } from './stages';
import { Terrain } from './terrain';

export interface RideFrame {
  distanceMeters: number;
  speedKmh: number;
  cadenceRpm: number;
  gradePercent: number;
  detour: DetourState;
  /** False while a quiz is up or the ride is over */
  moving: boolean;
  finished: boolean;
}

/** How far ahead and behind the world exists, in chunks */
const AHEAD = 13;
const BEHIND = 2;
const EYE = 1.62;
/** Japan rides on the left */
const LANE = -1.75;

interface Slot {
  from: number;
  to: number;
  make: () => Landmark;
  live: Landmark | null;
}

export class RideScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(62, 1, 0.12, 12000);
  private readonly mats: Materials;
  private readonly path: RoutePath;
  private readonly stage: Stage;
  private readonly terrain: Terrain;
  private readonly factory: ChunkFactory;
  private readonly sky: Sky;
  private readonly cockpit: Cockpit;
  private readonly drift = new Drift();
  private readonly confetti = new Confetti();
  private readonly chunks = new Map<number, THREE.Group>();
  private readonly slots: Slot[] = [];
  private readonly sea: THREE.Mesh | null = null;

  private s = 0;
  private speed = 0;
  private time = 0;
  private pedal = 0;
  private roll = 0;
  private pitch = 0;
  private coast = 0;
  private detourFrom = -1e6;
  private detourTo = -1e6;
  private pixelRatio: number;
  private readonly maxPixelRatio: number;
  /** Smoothed frame time, and how long (ms) since the resolution last changed */
  private slow = 0;
  private settled = 0;
  private warmup = 2500;
  private raiseAfter = 5000;

  constructor(canvas: HTMLCanvasElement, route: JapanRoute, quizCheckpoints: number[]) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxPixelRatio = this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);

    this.stage = getStage(route);
    this.mats = makeMaterials();
    this.mats.uniforms.uTotal.value = route.totalDistanceMeters;
    this.mats.uniforms.uBlueLine.value = this.stage.blueLine ? 1 : 0;
    this.path = new RoutePath(route, this.stage.zones);
    this.terrain = new Terrain(this.path, this.stage, route);
    const props = makeProps();
    this.factory = new ChunkFactory(this.path, this.terrain, this.stage, this.mats, props, quizCheckpoints);
    this.sky = new Sky(this.stage, this.mats);
    this.cockpit = new Cockpit(route.accentColor);
    this.camera.add(this.cockpit.group);
    this.camera.rotation.order = 'YXZ';
    this.scene.fog = this.sky.fog;
    this.scene.add(this.sky.group, this.sky.sun, this.sky.sun.target, this.sky.ambient, this.camera, this.drift.mesh, this.confetti.mesh);

    if (this.terrain.waterLevel !== null) {
      const g = new THREE.PlaneGeometry(22000, 22000);
      g.rotateX(-Math.PI / 2);
      this.sea = new THREE.Mesh(g, this.mats.water);
      this.sea.position.y = this.terrain.waterLevel;
      this.scene.add(this.sea);
    }

    this.planLandmarks(route, { path: this.path, terrain: this.terrain, mats: this.mats, props });
  }

  private planLandmarks(route: JapanRoute, ctx: LandmarkContext) {
    const add = (from: number, to: number, make: () => Landmark) => this.slots.push({ from, to, make, live: null });
    for (const l of this.stage.landmarks) add(l.at, l.at + (l.length ?? 0) + (l.type === 'islands' ? 600 : 0), () => makeLandmark(l, ctx));

    const total = route.totalDistanceMeters;
    const clearOfBridge = (s: number) => (this.terrain.bridgeAt(s, 2) ? 5.2 : 6.6);
    route.segments.forEach((seg, i) => {
      if (!seg.landmark || i === 0) return;
      const { en, jp } = splitLandmark(seg.landmark);
      const at = seg.startMeters + 6;
      add(at, at, () => ({ group: makeBoard(ctx, at, -clearOfBridge(at), jp || en, jp ? en : '', '#0b4ea2') }));
    });
    add(0, 0, () => ({ group: makeArch(ctx, 0, 'スタート', 'START', route.accentColor, false) }));
    add(total - 1000, total - 1000, () => ({ group: makeArch(ctx, total - 1000, 'ラスト 1 km', 'LAST KILOMETRE', '#d3222a', false) }));
    for (const m of [500, 400, 300, 200, 100])
      add(total - m, total - m, () => {
        const group = new THREE.Group();
        for (const sd of [-1, 1]) group.add(makeBoard(ctx, total - m, sd * 6.9, `あと ${m} m`, 'TO GO', m > 200 ? '#1d7a45' : '#d3222a', 1.5));
        return { group };
      });
    add(total, total, () => ({ group: makeArch(ctx, total, `ゴール ${this.stage.finishJp}`, `FINISH · ${route.nameEn}`, '#c9222b', true) }));
    add(total - 150, total + 40, () => makeCrowd(ctx, total - 150, total + 40));
  }

  resize(w: number, h: number) {
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the bars in view on very wide or tall windows
    this.camera.fov = clamp(74 - this.camera.aspect * 7, 54, 72);
    this.camera.updateProjectionMatrix();
    this.cockpit.fit(this.camera.fov);
  }

  /** Loads and unloads scenery. Limited per frame so riding stays smooth. */
  private stream(budget: number) {
    const here = Math.floor(this.s / CHUNK);
    for (let i = here - BEHIND; i <= here + AHEAD && budget > 0; i++) {
      if (this.chunks.has(i)) continue;
      const g = this.factory.build(i);
      this.chunks.set(i, g);
      this.scene.add(g);
      budget--;
    }
    for (const [i, g] of this.chunks) {
      const near = i <= here + 3;
      for (const o of g.children) if (o.name === CLOSE_UP) o.visible = near;
      if (i >= here - BEHIND && i <= here + AHEAD + 1) continue;
      this.scene.remove(g);
      ChunkFactory.dispose(g);
      this.chunks.delete(i);
    }
    for (const slot of this.slots) {
      const near = this.s > slot.from - 1350 && this.s < slot.to + 140;
      if (near && !slot.live && budget > 0) {
        slot.live = slot.make();
        this.scene.add(slot.live.group);
        budget--;
      } else if (!near && slot.live) {
        this.scene.remove(slot.live.group);
        disposeGroup(slot.live.group);
        slot.live = null;
      }
    }
  }

  private trackDetour(f: RideFrame) {
    if (!f.detour.active) return;
    const to = f.distanceMeters + f.detour.remainingMeters;
    const name = f.detour.labelEn.toLowerCase();
    this.mats.uniforms.uSurface.value = name.includes('mud') ? 1 : name.includes('cobble') ? 2 : name.includes('wind') ? 3 : 0;
    this.detourTo = to;
    this.detourFrom = to - f.detour.totalMeters;
    this.mats.uniforms.uDetour.value.set(this.detourFrom, this.detourTo);
  }

  /** Advances and draws one frame. `dt` in seconds. */
  frame(dt: number, f: RideFrame) {
    this.time += dt;
    this.mats.uniforms.uTime.value = this.time;
    const total = this.path.total;

    // The game ticks at 10 Hz: glide between ticks and ease out any drift
    const wanted = f.moving ? f.speedKmh / 3.6 : 0;
    this.speed += (wanted - this.speed) * Math.min(1, dt * 5);
    if (f.finished) {
      // Roll on past the line instead of stopping dead
      this.coast += dt;
      this.speed = 0;
      this.s = Math.max(this.s, total) + 7 * Math.exp(-this.coast * 0.55) * dt;
    } else {
      this.coast = 0;
      const gap = f.distanceMeters - this.s;
      if (Math.abs(gap) > 40) this.s = f.distanceMeters;
      else this.s += (f.moving ? this.speed * dt : 0) + gap * Math.min(1, dt * 2.5);
    }
    const s = this.s;
    const v = f.finished ? 7 * Math.exp(-this.coast * 0.55) : this.speed;

    this.stream(this.chunks.size ? 1 : 1000);
    this.trackDetour(f);

    const offroad = s > this.detourFrom && s < this.detourTo && v > 0.3 ? 1 : 0;
    const cadence = f.cadenceRpm > 0 ? f.cadenceRpm : v > 0.3 ? 65 : 0;
    if (v > 0.3) this.pedal += (cadence / 60) * Math.PI * 2 * dt;

    // Camera: on the left lane, looking where the road goes
    const eye = this.path.offset(s, LANE);
    const reach = 13 + v * 0.7;
    const aim = this.path.offset(s + reach, LANE * 0.8);
    const near = this.path.at(s + 5);
    const back = this.path.at(s - 5);
    const slope = Math.atan2(near.y - back.y, 10);
    this.pitch += (slope - this.pitch) * Math.min(1, dt * 4);
    const sway = v > 0.3 ? Math.sin(this.pedal) : 0;
    const bump = offroad * (Math.sin(this.time * 31) * 0.012 + Math.sin(this.time * 47.3) * 0.009);
    const yaw = Math.atan2(-(aim.x - eye.x), -(aim.z - eye.z));
    const curve = this.path.curvature(s + 4);
    const lean = clamp(-curve * v * v * 0.055, -0.09, 0.09);
    this.roll += (lean - this.roll) * Math.min(1, dt * 2.5);
    this.camera.position.set(eye.x + Math.cos(eye.h) * sway * 0.018, eye.y + EYE + bump + Math.abs(sway) * 0.008, eye.z);
    // Follow part of the slope: enough to feel tipped back on a climb without losing the view
    this.camera.rotation.set(-0.075 + this.pitch * 0.72 + bump * 0.25, yaw, this.roll + sway * 0.0025);

    this.cockpit.update(dt, this.time, v, curve, this.pedal, offroad, {
      speedKmh: f.finished ? v * 3.6 : f.moving ? f.speedKmh : 0,
      gradePercent: f.gradePercent,
      remainingMeters: Math.max(0, total - s),
    });

    const focus = this.path.at(s + 48);
    this.sky.update(clamp(s / total, 0, 1), this.camera.position, new THREE.Vector3(focus.x, focus.y, focus.z));
    if (this.sea && this.stage.water) {
      this.sea.visible = s > this.stage.water.from && s < this.stage.water.to;
      this.sea.position.x = this.camera.position.x;
      this.sea.position.z = this.camera.position.z;
    }

    const windy = offroad && this.mats.uniforms.uSurface.value === 3;
    const zone = this.stage.zones[this.terrain.zoneIndex(s)];
    this.drift.update(this.time, dt, this.camera.position, windy ? 'dust' : this.terrain.bridgeAt(s) ? 'none' : zone.drift ?? 'none', windy ? 9 : 0.4);

    if (f.finished && !this.confetti.fired) {
      const l = this.path.offset(s + 7, -5);
      const r = this.path.offset(s + 7, 5);
      this.confetti.fire(new THREE.Vector3(l.x, l.y + 1, l.z), new THREE.Vector3(r.x, r.y + 1, r.z));
    } else if (!f.finished && this.confetti.fired) this.confetti.reset();
    this.confetti.update(dt);

    for (const slot of this.slots) if (s > slot.from - 700) slot.live?.update?.(this.time, dt);

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Drops resolution on machines that can't hold ~40 fps, and restores it when they can.
   * Call just before `frame`: changing resolution wipes the canvas.
   */
  tune(frameMs: number) {
    if (frameMs > 200) return;
    // The first frames are always slow while shaders compile
    if (this.warmup > 0) {
      this.warmup -= frameMs;
      return;
    }
    this.settled += frameMs;
    this.slow = mix(this.slow || frameMs, frameMs, 0.03);
    const before = this.pixelRatio;
    if (this.slow > 25) {
      this.pixelRatio = Math.max(0.6, before * 0.85);
      // Wait longer before each retry so it can't keep bouncing up and down
      this.raiseAfter = Math.min(60000, this.raiseAfter * 2);
    } else if (this.slow < 17.5 && this.settled > this.raiseAfter) {
      this.pixelRatio = Math.min(this.maxPixelRatio, before * 1.18);
    }
    if (this.pixelRatio === before) return;
    this.slow = 20;
    this.settled = 0;
    this.renderer.setPixelRatio(this.pixelRatio);
  }

  get stats() {
    return { ...this.renderer.info.render, s: this.s, pixelRatio: this.pixelRatio };
  }

  dispose() {
    for (const g of this.chunks.values()) ChunkFactory.dispose(g);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
    });
    this.mats.atlas.dispose();
    this.mats.uniforms.uNoise.value.dispose();
    this.renderer.dispose();
    // Browsers cap live WebGL contexts, so hand this one back straight away
    this.renderer.forceContextLoss();
  }
}

function disposeGroup(group: THREE.Group) {
  group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh) {
      const mat = o.material as THREE.Material & { map?: THREE.Texture | null };
      // Sign artwork is unique to each board; everything else shares the atlas
      if (mat.map instanceof THREE.CanvasTexture) {
        mat.map.dispose();
        mat.dispose();
      }
      if (!(o instanceof THREE.InstancedMesh)) o.geometry.dispose();
    }
  });
}
