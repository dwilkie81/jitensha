import * as THREE from 'three';
import type { Materials } from './materials';
import { clamp, fbm, mix, smoothstep } from './noise';
import type { Mood, Stage } from './stages';

const RIDGE_FRAG = /* glsl */ `
  varying float vUp;
  uniform vec3 uHorizon, uRidge;
  uniform float uHaze;
  void main() {
    vec3 c = mix(uRidge * (0.45 + uHorizon * 0.6), uHorizon, clamp(uHaze + (1.0 - vUp) * 0.45, 0.0, 1.0));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

/** Sky dome, clouds, sun, distant ridges and Mt Fuji. All of it travels with the rider. */
export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight('#ffffff', 3);
  readonly ambient = new THREE.HemisphereLight('#ffffff', '#887755', 1.5);
  readonly fog = new THREE.FogExp2('#ffffff', 0.001);
  private readonly mats: Materials;
  private readonly moods: Mood[];
  private readonly fuji: THREE.Mesh | null = null;

  constructor(stage: Stage, mats: Materials) {
    this.mats = mats;
    this.moods = stage.moods;
    const u = mats.uniforms as unknown as Record<string, THREE.IUniform>;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(9000, 32, 24),
      new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform vec3 uTop, uHorizon, uSunColor, uSunDir;
          uniform sampler2D uNoise;
          uniform float uTime, uCloud;
          float cloud(vec2 p) {
            vec2 t = vec2(uTime * 0.0006, uTime * 0.0002);
            float n = texture2D(uNoise, p * 0.045 + t).r * 0.6 + texture2D(uNoise, p * 0.13 + t * 2.0).r * 0.28 + texture2D(uNoise, p * 0.31 - t).b * 0.14;
            return smoothstep(0.6 - uCloud * 0.26, 0.8 - uCloud * 0.22, n);
          }
          void main() {
            vec3 d = normalize(vDir);
            float up = max(d.y, 0.0);
            vec3 col = mix(uHorizon, uTop, 1.0 - pow(1.0 - min(up * 1.15, 1.0), 2.6));
            float s = max(dot(d, uSunDir), 0.0);
            col += uSunColor * (pow(s, 6.0) * 0.1 + pow(s, 60.0) * 0.3 + pow(s, 900.0) * 1.2);
            col += uSunColor * smoothstep(0.99962, 0.9998, s) * 5.0;
            if (d.y > 0.01) {
              vec2 p = d.xz / (d.y + 0.09) * 1.6;
              float c = cloud(p);
              // Sample towards the sun for a lit edge and a shaded base
              float lit = clamp(c - cloud(p + normalize(uSunDir.xz + 1e-4) * 0.35) * 0.75 + 0.35, 0.0, 1.0);
              vec3 shade = mix(uTop, uHorizon, 0.55) * 0.92;
              vec3 cc = mix(shade, mix(vec3(1.0), uSunColor, 0.4) * 1.05, lit);
              col = mix(col, cc, c * smoothstep(0.015, 0.16, d.y) * 0.92);
            }
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      })
    );
    dome.renderOrder = -10;
    this.group.add(dome);

    // Three ridgelines, each fainter than the one in front
    for (let layer = 0; layer < 3; layer++) {
      const R = 7600 - layer * 1100;
      const n = 260;
      const pos: number[] = [];
      const up: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const q = 5 + layer * 2;
        const x = Math.cos(a) * q + layer * 31;
        const y = Math.sin(a) * q + layer * 17;
        let h = 0.55 + fbm(x, y, 5) * 1.15;
        h = Math.max(0, mix(h, (h - 0.55) * 1.5, stage.backdrop.gaps));
        const top = h * stage.backdrop.height * R * (1 - layer * 0.24);
        for (const [yy, k] of [[-1400, 0], [0, 0], [top, 1]]) {
          pos.push(Math.sin(a) * R, yy, -Math.cos(a) * R);
          up.push(k);
        }
        if (i < n)
          for (const k of [0, 1]) {
            const b = i * 3 + k;
            idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
          }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('up', new THREE.Float32BufferAttribute(up, 1));
      g.setIndex(idx);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { uHorizon: u.uHorizon, uRidge: { value: new THREE.Color(stage.backdrop.ridge) }, uHaze: { value: 0.62 - layer * 0.17 } },
          side: THREE.DoubleSide,
          depthWrite: false,
          vertexShader: `attribute float up; varying float vUp; void main() { vUp = up; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: RIDGE_FRAG,
        })
      );
      m.renderOrder = -8 + layer;
      this.group.add(m);
    }

    if (stage.backdrop.fuji) {
      this.fuji = this.makeFuji(u);
      this.group.add(this.fuji);
    }

    this.group.traverse((o) => (o.frustumCulled = false));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -75;
    cam.right = cam.top = 75;
    cam.near = 1;
    cam.far = 420;
    this.sun.shadow.normalBias = 0.35;
    this.sun.shadow.bias = -0.0006;
  }

  private makeFuji(u: Record<string, THREE.IUniform>): THREE.Mesh {
    const H = 1500;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      // Concave volcanic flanks
      pts.push(new THREE.Vector2(130 + 3300 * Math.pow(1 - t, 1.85), t * H - 60));
    }
    pts.push(new THREE.Vector2(0, H - 110));
    const g = new THREE.LatheGeometry(pts, 96);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const a = Math.atan2(z, x);
      const gully = fbm(Math.cos(a) * 9 + 4, Math.sin(a) * 9 + y / 900, 4);
      const k = 1 + gully * 0.13 * smoothstep(0, 500, y + 60) * (1 - 0.7 * smoothstep(H - 500, H - 100, y));
      p.setXYZ(i, x * k, y + (y > H - 100 ? gully * 14 : 0), z * k);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vP; varying vec3 vN;
          uniform vec3 uHorizon, uTop, uSunColor, uSunDir;
          uniform sampler2D uNoise;
          void main() {
            float a = atan(vP.z, vP.x);
            float streak = texture2D(uNoise, vec2(a * 3.2, vP.y * 0.00025)).b - 0.5 + (texture2D(uNoise, vec2(a * 9.0, vP.y * 0.0009)).b - 0.5) * 0.6;
            float snow = smoothstep(760.0, 900.0, vP.y + streak * 1100.0);
            float light = 0.42 + 0.75 * max(dot(normalize(vN), uSunDir), 0.0);
            vec3 rock = vec3(0.13, 0.17, 0.27);
            vec3 col = mix(rock, vec3(0.93, 0.95, 1.0), snow) * light * mix(vec3(1.0), uSunColor * 1.15, 0.65);
            float haze = mix(1.0, 0.24, smoothstep(-20.0, 900.0, vP.y));
            gl_FragColor = vec4(mix(col, mix(uHorizon, uTop, 0.12), haze), 1.0);
            #include <colorspace_fragment>
          }`,
      })
    );
    m.renderOrder = -9;
    return m;
  }

  /** `progress` runs 0..1 through the stage. */
  update(progress: number, camera: THREE.Vector3, focus: THREE.Vector3) {
    const ms = this.moods;
    let i = 0;
    while (i < ms.length - 2 && progress > ms[i + 1].at) i++;
    const a = ms[i];
    const b = ms[i + 1];
    const t = clamp((progress - a.at) / (b.at - a.at), 0, 1);
    const u = this.mats.uniforms;
    const tmp = new THREE.Color();
    u.uTop.value.set(a.top).lerp(tmp.set(b.top), t);
    u.uHorizon.value.set(a.horizon).lerp(tmp.set(b.horizon), t);
    u.uSunColor.value.set(a.sun).lerp(tmp.set(b.sun), t);
    u.uCloud.value = mix(a.cloud, b.cloud, t);
    const az = THREE.MathUtils.degToRad(mix(a.azimuth, b.azimuth, t));
    const el = THREE.MathUtils.degToRad(mix(a.height, b.height, t));
    u.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

    this.fog.color.copy(u.uHorizon.value);
    this.fog.density = 0.00125 * mix(a.haze, b.haze, t);
    u.uFog.value = this.fog.density;

    this.sun.color.copy(u.uSunColor.value);
    this.sun.intensity = mix(a.sunPower, b.sunPower, t);
    this.ambient.color.copy(u.uTop.value).lerp(u.uHorizon.value, 0.6).lerp(tmp.set('#ffffff'), 0.3);
    this.ambient.groundColor.set('#8d8060').lerp(u.uHorizon.value, 0.25);
    this.ambient.intensity = mix(a.ambient, b.ambient, t);

    // Snap the shadow frame to whole texels or shadow edges shimmer
    const snap = 150 / 2048 * 8;
    const f = focus.clone();
    f.set(Math.round(f.x / snap) * snap, Math.round(f.y / snap) * snap, Math.round(f.z / snap) * snap);
    this.sun.target.position.copy(f);
    this.sun.position.copy(f).addScaledVector(u.uSunDir.value, 200);
    this.sun.target.updateMatrixWorld();

    this.group.position.copy(camera);
    if (this.fuji) {
      // Fuji looms larger as the stage goes on
      const s = mix(0.62, 1.12, smoothstep(0.1, 1, progress));
      this.fuji.scale.setScalar(s);
      this.fuji.position.set(mix(1500, 700, progress), -120, -5200);
    }
  }
}
