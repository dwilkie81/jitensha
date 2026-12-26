import * as THREE from 'three';
import { makeAtlas, makeNoiseTexture } from './textures';

/** Values shared by every shader in the scene and updated once per frame. */
export interface SceneUniforms {
  uTime: { value: number };
  uNoise: { value: THREE.Texture };
  uTop: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uSunColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uCloud: { value: number };
  uFog: { value: number };
  /** Detour start, end (metres along the route) */
  uDetour: { value: THREE.Vector2 };
  /** 0 gravel, 1 mud, 2 cobbles, 3 sandy headwind */
  uSurface: { value: number };
  uTotal: { value: number };
  uBlueLine: { value: number };
}

export interface Materials {
  uniforms: SceneUniforms;
  atlas: THREE.Texture;
  foliage: THREE.Material;
  solid: THREE.MeshLambertMaterial;
  glow: THREE.MeshBasicMaterial;
  ground: THREE.Material;
  paint: THREE.MeshLambertMaterial;
  road: THREE.Material;
  water: THREE.Material;
  wire: THREE.LineBasicMaterial;
}

const ROAD_SURFACE = /* glsl */ `
  float lat = vRoad.x;
  float along = vRoad.y;
  vec3 nA = texture2D(uNoise, vRoad * 0.9).rgb;
  vec3 nB = texture2D(uNoise, vRoad * 0.071).rgb;
  float grain = nA.g - 0.5;
  // Worn asphalt: tyre tracks polished lighter, patches of repair, fine cracks
  float tracks = exp(-pow(abs(abs(lat) - 1.8) - 0.75, 2.0) * 7.0);
  vec3 tar = vec3(0.105, 0.108, 0.115) * (1.0 + grain * 0.55 + (nB.r - 0.5) * 0.7) + tracks * 0.018;
  float crack = smoothstep(0.018, 0.0, abs(nB.b - 0.5)) * smoothstep(0.52, 0.62, nB.r);
  tar *= 1.0 - crack * 0.28;
  float wear = 0.72 + 0.28 * smoothstep(0.3, 0.6, nA.b);
  float edge = stripe(abs(lat), 3.2, 0.075) * wear;
  float dash = stripe(lat, 0.0, 0.075) * wear * dashes(along);
  tar = mix(tar, vec3(0.78), max(edge, dash));
  tar = mix(tar, vec3(0.02, 0.2, 0.62), uBlueLine * stripe(lat, -2.85, 0.07) * wear);

  // Start and finish lines
  float dGoal = min(abs(along - uTotal), abs(along));
  if (dGoal < 1.6) {
    float sq = mod(floor((lat + 40.0) / 0.4) + floor((along + 40.0) / 0.4), 2.0);
    tar = mix(vec3(0.02), vec3(0.85), sq);
  }

  // Off-road detour surface
  float ragged = (nB.r - 0.5) * 9.0 + (nA.b - 0.5) * 2.0;
  float off = smoothstep(uDetour.x - 1.0, uDetour.x + 3.0, along + ragged) * (1.0 - smoothstep(uDetour.y - 3.0, uDetour.y + 1.0, along + ragged));
  if (off > 0.0) {
    vec3 dirt;
    float ruts = exp(-pow(abs(abs(lat + 1.0) - 0.8), 2.0) * 9.0);
    if (uSurface < 0.5) {
      dirt = mix(vec3(0.27, 0.23, 0.18), vec3(0.5, 0.46, 0.4), smoothstep(0.35, 0.7, nA.g)) * (0.75 + nB.r * 0.5);
    } else if (uSurface < 1.5) {
      dirt = mix(vec3(0.16, 0.095, 0.05), vec3(0.26, 0.17, 0.1), nA.b) * (0.7 + nB.r * 0.6);
      float puddle = smoothstep(0.56, 0.62, nB.b);
      dirt = mix(dirt, uHorizon * 0.5, puddle * 0.7);
    } else if (uSurface < 2.5) {
      vec2 q = vec2(lat * 3.4 + 0.5 * mod(floor(along * 3.4), 2.0), along * 3.4);
      vec2 f = abs(fract(q) - 0.5);
      float gap = smoothstep(0.36, 0.48, max(f.x, f.y));
      float tone = fract(sin(dot(floor(q), vec2(12.9, 78.2))) * 43758.5);
      dirt = mix(vec3(0.3, 0.29, 0.27) * (0.65 + tone * 0.6), vec3(0.07, 0.07, 0.05), gap) * (0.8 + nA.b * 0.4);
    } else {
      dirt = mix(vec3(0.5, 0.42, 0.29), vec3(0.62, 0.55, 0.4), nA.b) * (0.75 + nB.r * 0.5);
    }
    dirt *= 1.0 - ruts * 0.3;
    tar = mix(tar, dirt, off);
  }
  diffuseColor.rgb = tar;
`;

export function makeMaterials(): Materials {
  const uniforms: SceneUniforms = {
    uTime: { value: 0 },
    uNoise: { value: makeNoiseTexture() },
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uCloud: { value: 0.4 },
    uFog: { value: 0.001 },
    uDetour: { value: new THREE.Vector2(-1e6, -1e6) },
    uSurface: { value: 0 },
    uTotal: { value: 0 },
    uBlueLine: { value: 0 },
  };
  const atlas = makeAtlas();

  const foliage = new THREE.MeshLambertMaterial({
    map: atlas,
    vertexColors: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  foliage.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = instanceMatrix[3].xyz;
        float k = uTime * 1.2 + root.x * 0.11 + root.z * 0.17;
        float bend = max(position.y, 0.0);
        transformed.x += sin(k) * bend * 0.013 + sin(uTime * 3.1 + position.x * 4.0 + root.x) * 0.02;
        transformed.z += cos(k * 0.8) * bend * 0.011;
      #endif`
    );
    // Leaf cards carry crown-shaped normals, so back faces must not flip them
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;'
    );
  };

  // The leaf artwork is mid-grey, so lift it back to full brightness
  foliage.color.setScalar(1.95);

  const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  ground.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = uniforms.uNoise;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform sampler2D uNoise;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 g1 = texture2D(uNoise, vGround * 0.31).rgb;
        vec3 g2 = texture2D(uNoise, vGround * 0.043).rgb;
        vec3 g3 = texture2D(uNoise, vGround * 0.0061).rgb;
        diffuseColor.rgb *= 0.52 + g1.g * 0.34 + g1.b * 0.22 + g2.b * 0.3 + g3.r * 0.24;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.2, 1.04, 0.72), smoothstep(0.45, 0.75, g2.r) * 0.6);
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.82);`
      );
  };

  const road = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
  road.onBeforeCompile = (sh) => {
    for (const k of ['uNoise', 'uDetour', 'uSurface', 'uTotal', 'uBlueLine', 'uHorizon'] as const)
      sh.uniforms[k] = uniforms[k];
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 road;\nvarying vec2 vRoad;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = road;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vRoad;
        uniform sampler2D uNoise;
        uniform vec2 uDetour;
        uniform float uSurface;
        uniform float uTotal;
        uniform float uBlueLine;
        uniform vec3 uHorizon;
        float stripe(float x, float c, float halfW) {
          float fw = max(fwidth(x), 1e-4);
          return clamp((halfW - abs(x - c)) / fw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * halfW / fw + 0.25);
        }
        float dashes(float s) {
          float fw = max(fwidth(s), 1e-4);
          float d = abs(mod(s, 10.0) - 2.5);
          return mix(clamp((2.5 - d) / fw + 0.5, 0.0, 1.0), 0.5, smoothstep(3.0, 9.0, fw));
        }`
      )
      .replace('#include <color_fragment>', ROAD_SURFACE);
  };

  const water = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      uniform sampler2D uNoise;
      uniform float uTime, uFog;
      uniform vec3 uTop, uHorizon, uSunColor, uSunDir;
      vec2 ripple(vec2 p, vec2 dir, float scale) {
        vec2 q = p * scale + dir * uTime;
        float e = 0.004;
        float h = texture2D(uNoise, q).b;
        return vec2(texture2D(uNoise, q + vec2(e, 0.0)).b - h, texture2D(uNoise, q + vec2(0.0, e)).b - h) / e * 0.013;
      }
      void main() {
        vec3 view = cameraPosition - vWorld;
        float dist = length(view);
        view /= dist;
        float calm = 1.0 / (1.0 + dist * 0.006);
        vec2 r = (ripple(vWorld.xz, vec2(0.011, 0.007), 0.021) + ripple(vWorld.zx, vec2(-0.008, 0.012), 0.047) * 0.8
          + ripple(vWorld.xz, vec2(0.004, -0.005), 0.0053) * 1.2) * calm;
        vec3 n = normalize(vec3(-r.x, 1.0, -r.y));
        float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
        vec3 refl = reflect(-view, n);
        vec3 sky = mix(uHorizon, uTop, pow(clamp(refl.y, 0.0, 1.0), 0.55));
        float patchy = texture2D(uNoise, vWorld.xz * 0.0011).r;
        vec3 deep = mix(vec3(0.006, 0.07, 0.1), vec3(0.012, 0.15, 0.17), patchy) * (0.5 + uHorizon.b);
        vec3 col = mix(deep, sky * 0.92, clamp(fresnel, 0.0, 0.85));
        float glint = pow(max(dot(refl, uSunDir), 0.0), 260.0) * 3.0 + pow(max(dot(refl, uSunDir), 0.0), 24.0) * 0.18;
        col += uSunColor * glint;
        float haze = 1.0 - exp(-pow(dist * uFog * 0.55, 2.0));
        gl_FragColor = vec4(mix(col, uHorizon, haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });

  return {
    uniforms,
    atlas,
    foliage,
    solid: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    ground,
    paint: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    road,
    water,
    wire: new THREE.LineBasicMaterial({ color: '#2b2e33' }),
  };
}
