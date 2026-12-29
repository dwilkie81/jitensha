import * as THREE from 'three';
import { makeRng } from './noise';

const COUNT = 260;
const BOX = 34;

/** Petals, leaves or dust drifting past; they wrap round so the air is always full. */
export class Drift {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds: Float32Array;
  private amount = 0;
  private readonly color = new THREE.Color('#ffffff');
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  constructor() {
    const g = new THREE.PlaneGeometry(0.055, 0.04);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), COUNT);
    this.mesh.frustumCulled = false;
    const rng = makeRng(21);
    this.seeds = Float32Array.from({ length: COUNT * 4 }, () => rng());
  }

  update(time: number, dt: number, cam: THREE.Vector3, kind: 'petal' | 'leaf' | 'dust' | 'none', wind: number) {
    this.amount += ((kind === 'none' ? 0 : 1) - this.amount) * Math.min(1, dt * 0.8);
    if (kind !== 'none') this.color.lerp(new THREE.Color(kind === 'petal' ? '#ffc6d8' : kind === 'leaf' ? '#e07a30' : '#d9c08c'), Math.min(1, dt * 1.5));
    (this.mesh.material as THREE.MeshLambertMaterial).color.copy(this.color);
    const n = Math.floor(COUNT * this.amount);
    this.mesh.count = n;
    const wrap = (v: number, c: number) => c + ((((v - c) % BOX) + BOX * 1.5) % BOX) - BOX / 2;
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = this.seeds.subarray(i * 4, i * 4 + 4);
      const t = time + a * 60;
      this.p.set(
        wrap(a * BOX + t * (0.5 + b * 0.4) + Math.sin(t * 1.3 + d * 6) * 0.6, cam.x),
        wrap(b * BOX - t * (0.45 + c * 0.4), cam.y),
        // Headwind blows straight at the rider (+z)
        wrap(c * BOX + t * wind + Math.cos(t * 1.1) * 0.5, cam.z)
      );
      this.e.set(t * (1 + d * 2), t * 1.4, d * 6);
      this.s.set(1 + d * 0.6, 1, 1);
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e), this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const PAPER = ['#ff4d5e', '#ffd23f', '#3bceac', '#4d96ff', '#ff8fd2', '#ffffff'].map((c) => new THREE.Color(c));

/** Confetti cannons either side of the finish line. */
export class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: THREE.Vector3[] = [];
  private readonly vel: THREE.Vector3[] = [];
  private age = -1;

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.13, 0.08),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      700
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < 700; i++) {
      this.mesh.setColorAt(i, PAPER[i % PAPER.length]);
      this.pos.push(new THREE.Vector3());
      this.vel.push(new THREE.Vector3());
    }
  }

  get fired() {
    return this.age >= 0;
  }

  fire(left: THREE.Vector3, right: THREE.Vector3) {
    this.age = 0;
    this.mesh.visible = true;
    const inwards = right.clone().sub(left).normalize();
    this.pos.forEach((p, i) => {
      const s = i % 2 ? 1 : -1;
      p.copy(s < 0 ? left : right);
      this.vel[i].copy(inwards).multiplyScalar(-s * (1 + Math.random() * 6));
      this.vel[i].y = 6 + Math.random() * 9;
      this.vel[i].z += (Math.random() - 0.7) * 9;
    });
  }

  reset() {
    this.age = -1;
    this.mesh.visible = false;
  }

  update(dt: number) {
    if (this.age < 0) return;
    this.age += dt;
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    this.pos.forEach((p, i) => {
      const v = this.vel[i];
      v.multiplyScalar(1 - dt * 1.1);
      v.y -= dt * 4.2;
      p.addScaledVector(v, dt);
      m.makeRotationFromEuler(e.set(this.age * (3 + (i % 5)), i, this.age * 2)).setPosition(p);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
