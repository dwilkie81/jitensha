import * as THREE from 'three';

export interface CockpitReadout {
  speedKmh: number;
  gradePercent: number;
  remainingMeters: number;
}

/** First-person mountain-bike cockpit, attached to the camera. */
export class Cockpit {
  readonly group = new THREE.Group();
  private readonly bars = new THREE.Group();
  private readonly wheel = new THREE.Group();
  private readonly screen: CanvasRenderingContext2D;
  private readonly screenTex: THREE.CanvasTexture;
  private lastDraw = -1;
  private steer = 0;

  constructor(accent: string) {
    const metal = new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.38, metalness: 0.65 });
    const alloy = new THREE.MeshStandardMaterial({ color: '#aeb6bc', roughness: 0.3, metalness: 0.75 });
    const rubber = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.95 });
    const colour = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 });
    const glove = new THREE.MeshStandardMaterial({ color: '#4a525e', roughness: 0.9 });
    const sleeve = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.95 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.bars) => {
      const mesh = new THREE.Mesh(g, m);
      parent.add(mesh);
      return mesh;
    };
    const tube = (pts: [number, number, number][], r: number, m: THREE.Material) =>
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 28, r, 10), m);
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
      const d = b.clone().sub(a);
      const mesh = add(new THREE.CapsuleGeometry(r, d.length(), 6, 12), m);
      mesh.position.copy(a).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      return mesh;
    };
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

    // Riser bar, stem and headset
    tube([[-0.4, 0.035, 0.06], [-0.22, 0.03, 0.025], [-0.09, 0.002, 0], [0.09, 0.002, 0], [0.22, 0.03, 0.025], [0.4, 0.035, 0.06]], 0.0125, metal);
    const stem = add(new THREE.BoxGeometry(0.046, 0.042, 0.1), metal);
    stem.position.set(0, 0, 0.045);
    const cap = add(new THREE.CylinderGeometry(0.024, 0.026, 0.05, 18), alloy);
    cap.position.set(0, 0.006, 0.1);

    for (const s of [-1, 1]) {
      const grip = limb(v(s * 0.275, 0.033, 0.035), v(s * 0.385, 0.035, 0.057), 0.0175, rubber);
      grip.scale.set(1, 1, 1);
      for (const x of [0.262, 0.398]) {
        const collar = add(new THREE.CylinderGeometry(0.0205, 0.0205, 0.012, 16), colour);
        collar.position.set(s * x, 0.0335, x < 0.3 ? 0.032 : 0.06);
        collar.rotation.z = Math.PI / 2;
      }
      // Brake lever, clamp and shifter pod
      const clamp = add(new THREE.BoxGeometry(0.03, 0.034, 0.04), metal);
      clamp.position.set(s * 0.225, 0.028, 0.012);
      tube([[s * 0.215, 0.026, -0.01], [s * 0.245, 0.024, -0.05], [s * 0.32, 0.018, -0.052], [s * 0.36, 0.014, -0.04]], 0.0055, alloy);
      const pod = add(new THREE.BoxGeometry(0.036, 0.022, 0.034), metal);
      pod.position.set(s * 0.19, 0.012, 0.03);
      // Brake hose sweeping forward to the head tube
      tube([[s * 0.21, 0.03, -0.005], [s * 0.15, 0.05, -0.1], [s * 0.05, -0.01, -0.13], [s * 0.015, -0.1, -0.06]], 0.0035, rubber);

      // Gloved hand wrapped round the grip, then the sleeve
      const palm = add(new THREE.SphereGeometry(0.04, 16, 12), glove);
      palm.scale.set(1.15, 0.62, 1.05);
      palm.position.set(s * 0.332, 0.058, 0.062);
      for (let f = 0; f < 4; f++) {
        const x = s * (0.298 + f * 0.0225);
        limb(v(x, 0.062, 0.03), v(x - s * 0.002, 0.045, 0.004), 0.0112, glove);
        if (f > 0) limb(v(x - s * 0.002, 0.045, 0.004), v(x, 0.016, 0.018), 0.0105, glove);
      }
      limb(v(s * 0.298, 0.052, 0.07), v(s * 0.258, 0.034, 0.052), 0.0125, glove);
      limb(v(s * 0.34, 0.056, 0.095), v(s * 0.36, 0.035, 0.15), 0.031, glove);
      limb(v(s * 0.365, 0.03, 0.165), v(s * 0.45, -0.09, 0.42), 0.042, sleeve);
    }

    // Bike computer on an out-front mount
    const unit = add(new THREE.BoxGeometry(0.066, 0.014, 0.094), rubber);
    unit.position.set(0, 0.036, -0.05);
    unit.rotation.x = 0.42;
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 272;
    this.screen = c.getContext('2d')!;
    this.screenTex = new THREE.CanvasTexture(c);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const face = add(new THREE.PlaneGeometry(0.056, 0.08), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    face.position.set(0, 0.0438, -0.0468);
    face.rotation.x = -Math.PI / 2 + 0.42;

    // Knobbly front tyre turning below the bar
    const tyre = add(new THREE.TorusGeometry(0.33, 0.03, 12, 60), rubber, this.wheel);
    tyre.rotation.y = Math.PI / 2;
    const knob = new THREE.InstancedMesh(new THREE.BoxGeometry(0.013, 0.012, 0.02), rubber, 144);
    const m = new THREE.Matrix4();
    const e = new THREE.Euler();
    for (let i = 0; i < 144; i++) {
      const a = (Math.floor(i / 3) / 48) * Math.PI * 2;
      const side = (i % 3) - 1;
      const r = 0.362 - Math.abs(side) * 0.008;
      m.makeRotationFromEuler(e.set(-a, 0, 0)).setPosition(side * 0.02, Math.cos(a) * r, -Math.sin(a) * r);
      knob.setMatrixAt(i, m);
    }
    this.wheel.add(knob);

    this.bars.position.set(0, -0.35, -0.62);
    this.bars.rotation.x = 0.12;
    this.wheel.position.set(0, -0.93, -1.02);
    this.group.add(this.bars, this.wheel);
    this.group.traverse((o) => {
      o.frustumCulled = false;
      o.receiveShadow = false;
    });
  }

  /** Keeps the bars at the bottom edge of the view whatever the field of view. */
  fit(fov: number) {
    this.group.position.y = 0.62 * (Math.tan(THREE.MathUtils.degToRad(61.5 / 2)) - Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  }

  update(dt: number, time: number, speedMs: number, curvature: number, pedal: number, shake: number, info: CockpitReadout) {
    this.steer += (curvature * 5 - this.steer) * Math.min(1, dt * 4);
    const sway = speedMs > 0.3 ? Math.sin(pedal) : 0;
    const rattle = shake * (Math.sin(time * 61) * 0.004 + Math.sin(time * 43) * 0.003);
    this.bars.rotation.y = -this.steer + sway * 0.012;
    this.bars.rotation.z = -sway * 0.018;
    this.bars.position.set(sway * 0.006, -0.35 + rattle + (speedMs > 0.3 ? Math.sin(pedal * 2) * 0.0018 : 0), -0.62);
    this.wheel.rotation.set(0, -this.steer * 1.3, 0);
    for (const c of this.wheel.children) c.rotation.x -= (speedMs * dt) / 0.36;
    this.wheel.position.y = -0.93 + rattle * 1.6;
    if (time - this.lastDraw > 0.5) {
      this.lastDraw = time;
      this.drawScreen(info);
    }
  }

  private drawScreen(r: CockpitReadout) {
    const c = this.screen;
    c.fillStyle = '#0d1418';
    c.fillRect(0, 0, 192, 272);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '800 84px system-ui, sans-serif';
    c.fillText(r.speedKmh.toFixed(0), 96, 92);
    c.fillStyle = '#8fa3ad';
    c.font = '600 22px system-ui, sans-serif';
    c.fillText('km/h', 96, 120);
    c.fillStyle = r.gradePercent > 6 ? '#ff7a59' : r.gradePercent > 2 ? '#ffc857' : '#68d391';
    c.font = '800 46px system-ui, sans-serif';
    c.fillText(`${r.gradePercent >= 0 ? '+' : ''}${r.gradePercent.toFixed(1)}%`, 96, 182);
    c.fillStyle = '#7cc4ff';
    c.font = '700 34px system-ui, sans-serif';
    c.fillText(`${(r.remainingMeters / 1000).toFixed(1)} km`, 96, 236);
    this.screenTex.needsUpdate = true;
  }
}
