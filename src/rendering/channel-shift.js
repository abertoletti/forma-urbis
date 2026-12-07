import * as THREE from 'three';
import { resample } from './paths.js';
import { createWaterMaterial } from './water.js';

/** Animate the flood, opening of the new river channel and abandonment of the old one. */
export function createChannelShift(oldLine, oldWidth, newLine, newWidths) {
  const N = 140;
  const old = resample(oldLine, N).map(([x, y]) => ({ x, y }));
  const wide = newWidths ?? newLine.map(() => [20, 20]);
  const nextValue = resample(newLine, N, wide).map(([x, y, sx, dx]) => ({ x, y, sx, dx }));
  // Blend historical and current channel widths at the shared endpoints.
  const meta = (oldWidth ?? 60) / 2;
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1);
    const end = s < 0.5 ? nextValue[0] : nextValue[N - 1];
    const k = THREE.MathUtils.smoothstep(Math.min(s, 1 - s), 0, 0.12);
    old[i].sx = end.sx + (meta - end.sx) * k;
    old[i].dx = end.dx + (meta - end.dx) * k;
    // Join the two channels smoothly at their ends.
    old[i].x = nextValue[i].x + (old[i].x - nextValue[i].x) * k;
    old[i].y = nextValue[i].y + (old[i].y - nextValue[i].y) * k;
  }
  const time = { value: 0 };
  const material = createWaterMaterial(time, { vertexColors: true });
  const elevations = new Map();
  const ribbon = (elevation) => {
    const pos = new Float32Array(N * 2 * 3);
    const col = new Float32Array(N * 2 * 4);
    const flow = new Float32Array(N * 2 * 2);
    const indices = [];
    for (let i = 0; i < N - 1; i++) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setAttribute("aFlow", new THREE.BufferAttribute(flow, 2));
    g.setIndex(indices);
    const m = new THREE.Mesh(g, material);
    m.renderOrder = -15;
    m.receiveShadow = true;
    elevations.set(m, elevation);
    return m;
  };
  const mOld = ribbon(0.36);
  const mNextValue = ribbon(0.34);
  // Spread muddy water over the ground between the two channels.
  const matFlood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
  matFlood.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aFlow;\nvarying vec2 vFlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = aFlow;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFlow;\nuniform float uTime;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float lat = abs(vFlow.y);
float lingue = 0.5 + 0.5 * sin(vFlow.x * 0.043 + uTime * 0.6) * sin(vFlow.x * 0.117 - uTime * 0.9 + 1.7);
float bordo = 1.0 - smoothstep(0.62 + 0.3 * lingue, 0.98, lat);
float onda = sin(lat * 26.0 - uTime * 3.2 + vFlow.x * 0.03);
float gorgo = sin(vFlow.x * 0.09 + sin(vFlow.y * 7.0 + uTime * 0.8) * 2.2 - uTime * 1.6);
diffuseColor.rgb *= 0.92 + 0.1 * onda * (0.6 + 0.4 * gorgo);
float fronte = smoothstep(0.8, 0.97, lat) * bordo;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.82, 0.72), fronte * (0.45 + 0.25 * onda));
diffuseColor.a *= bordo;`,
      );
  };
  matFlood.customProgramCacheKey = () => "water-Flood";
  const mFlood = ribbon(0.33);
  mFlood.material = matFlood;
  mFlood.renderOrder = -16;
  const length = (c) => c.reduce((s, p, i) => (i ? s + Math.hypot(p.x - c[i - 1].x, p.y - c[i - 1].y) : 0), 0);
  const lengths = new Map([
    [old, length(old)],
    [nextValue, length(nextValue)],
  ]);
  // Use a centreline midway between the courses for the flood surface.
  const half = old.map((v, i) => ({ x: (v.x + nextValue[i].x) / 2, y: (v.y + nextValue[i].y) / 2, deviation: Math.hypot(v.x - nextValue[i].x, v.y - nextValue[i].y) / 2 }));
  lengths.set(half, length(half));
  const mud = new THREE.Color(0x8d8064);
  const water = new THREE.Color(0xa9c4cf);
  const turbid = new THREE.Color(0xb8ad92);
  const foam = new THREE.Color(0xf6f3ea);
  const c = new THREE.Color();
  const ss = THREE.MathUtils.smoothstep;

  /** Write ribbon vertices with per-sample widths, colours and opacity. */
  function write(m, samples, values) {
    const g = m.geometry;
    const pos = g.attributes.position.array;
    const col = g.attributes.color.array;
    for (let i = 0; i < N; i++) {
      const a = samples[Math.max(0, i - 1)];
      const b = samples[Math.min(N - 1, i + 1)];
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / l;
      const ny = (b.x - a.x) / l;
      const { sx, dx, color, alpha } = values(i, i / (N - 1));
      const p = samples[i];
      const fl = g.attributes.aFlow.array;
      for (let side = 0; side < 2; side++) {
        const w = side ? -sx : dx;
        const k = i * 2 + side;
        // Pass longitudinal metres and the side of the channel to the shader.
        fl[k * 2] = (i / (N - 1)) * lengths.get(samples);
        fl[k * 2 + 1] = side ? -1 : 1;
        pos[k * 3] = p.x + nx * w;
        pos[k * 3 + 1] = elevations.get(m);
        pos[k * 3 + 2] = -(p.y + ny * w);
        col[k * 4] = color.r;
        col[k * 4 + 1] = color.g;
        col[k * 4 + 2] = color.b;
        col[k * 4 + 3] = alpha;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.aFlow.needsUpdate = true;
    // Match normals to triangle winding for double-sided shading.
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }

  let last = -1;
  function set(t) {
    if (t === last) return;
    last = t;
    const flood = ss(t, 0, 0.15) * (1 - ss(t, 0.45, 0.7));
    const front = ss(t, 0.18, 0.78) * 1.12; // oltre 1: il fronte esce a valle
    const turbidity = 0.5 * (1 - ss(t, 0.75, 0.95));
    const fade = 1 - ss(t, 0.9, 1);
    // Swell the old channel and drain it progressively downstream.
    const endpoints = (s) => ss(Math.min(s, 1 - s), 0, 0.1);
    write(mOld, old, (i, s) => {
      const clearContents = ss(t - 0.4 - 0.18 * s, 0, 0.32);
      const f = (1 + 0.28 * flood * endpoints(s)) * (1 - clearContents);
      c.copy(water).lerp(turbid, (0.55 * flood + 0.3 * clearContents) * endpoints(s));
      return { sx: old[i].sx * f, dx: old[i].dx * f, color: c, alpha: f > 0.02 ? 0.96 : 0 };
    });
    // Open the new channel behind a tapered front with leading foam.
    write(mNextValue, nextValue, (i, s) => {
      const behind = front - s;
      const opening = ss(behind, 0, 0.07);
      c.copy(water).lerp(turbid, turbidity * endpoints(s)).lerp(foam, 0.7 * (1 - ss(behind, 0, 0.05)) * (behind > -0.01 ? 1 : 0));
      return { sx: nextValue[i].sx * opening, dx: nextValue[i].dx * opening, color: c, alpha: opening > 0.01 ? fade : 0 };
    });
    // Extend floodwater beyond both banks during the inundation.
    const expand = ss(t, 0.02, 0.32) * (1 - ss(t, 0.5, 0.85));
    const wet = ss(t, 0.05, 0.3) * (1 - ss(t, 0.8, 1));
    write(mFlood, half, (i, s) => {
      const base = half[i].deviation + Math.max(old[i].sx, nextValue[i].sx);
      const sides = endpoints(s) * (0.7 + 0.3 * Math.sin(s * 11 + 0.4));
      const sx = base + expand * sides * (150 + 50 * Math.sin(s * 7 + 2.1));
      const dx = base + expand * sides * (120 + 60 * Math.sin(s * 5 + 0.3));
      c.copy(mud).lerp(water, 0.3 * expand);
      return { sx, dx, color: c, alpha: (0.4 + 0.45 * expand) * wet * endpoints(s) };
    });
    mOld.visible = t < 0.999;
    mNextValue.visible = t > 0.17 && t < 0.999;
    mFlood.visible = wet > 0.01;
  }
  set(0);
  return {
    mesh: [mOld, mNextValue, mFlood],
    material,
    set,
    scroll(dt) {
      time.value += dt;
    },
  };
}
