import * as THREE from 'three';
import { simplifyLine } from './paths.js';

export const surfaceRipples = `
vec3 riverSurface(vec3 base, vec2 p, float time) {
  // A low-frequency ripple stays visible without a moiré pattern at overview distances.
  float a = p.y * 0.55 + sin(p.x * 0.48) * 1.4 + time * 3.0;
  float b = p.y * 0.26 - p.x * 0.30 + time * 1.6;
  float fine = (1.0 - smoothstep(0.7, 2.5, fwidth(a)));
  float sheen = pow(max(0.0, sin(a)), 6.0) * (0.55 + 0.45 * sin(b));
  return mix(base * (0.94 + 0.055 * sin(b)), vec3(0.8, 0.93, 0.94), sheen * fine * 0.27);
}`;

export function watercourseVisible({ from, until }, year) {
  return (from === undefined || from <= year) && (until === undefined || year < until);
}

export function createWaterMaterial(time, { vertexColors = false, speed = 3.5 } = {}) {
  const material = new THREE.MeshStandardMaterial({
    color: vertexColors ? 0xffffff : 0x7eb7c5,
    vertexColors, roughness: .4, metalness: 0,
    transparent: vertexColors, depthWrite: !vertexColors,
    polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.uFlowTime = time;
    shader.uniforms.uFlowSpeed = { value: speed };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFlow;\nvarying vec2 vFlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFlow;\nuniform float uFlowTime;\nuniform float uFlowSpeed;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float downstream = vFlow.x - uFlowTime * uFlowSpeed;
float across = vFlow.y;
float longWave = downstream * 0.31 + sin(across * 5.3) * 1.7;
float crossWave = downstream * 0.57 - across * 8.0;
float detail = 1.0 - smoothstep(0.7, 2.5, max(fwidth(longWave), fwidth(crossWave)));
float crest = pow(max(0.0, sin(longWave)), 6.0) * (0.55 + 0.45 * sin(crossWave));
float bank = smoothstep(0.70, 0.99, abs(across));
float foam = bank * (0.09 + 0.28 * pow(max(0.0, sin(downstream * .38 + across * 5.0)), 4.0));
float shimmer = pow(max(0.0, sin(downstream * .105 + across * 4.1)), 4.0);
diffuseColor.rgb *= 0.89 + 0.07 * sin(longWave) * detail + 0.08 * bank;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.94, 0.96), (crest * 0.42 + foam) * detail + shimmer * 0.15);
`);
  };
  material.customProgramCacheKey = () => 'shared-watercourse';
  return material;
}

// Coordinates run upstream to downstream. aFlow stores longitudinal metres and the side of the channel.
export function createWatercourse(course, time) {
  const points = simplifyLine(course.points, Math.min(.25, course.width * .08));
  const position = [], flow = [], indices = [];
  const half = course.width / 2;
  const normal = (a, b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  };
  let distance = 0;
  for (const [i, p] of points.entries()) {
    const prev = points[i - 1], next = points[i + 1];
    if (prev) distance += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    const a = normal(prev ?? p, prev ? p : next);
    const b = normal(next ? p : prev, next ?? p);
    const length = Math.hypot(a[0] + b[0], a[1] + b[1]);
    const miter = length > .01 ? [(a[0] + b[0]) / length, (a[1] + b[1]) / length] : b;
    const inset = half / Math.max(.55, miter[0] * b[0] + miter[1] * b[1]);
    for (const side of [-1, 1]) {
      position.push(p[0] + miter[0] * inset * side, .105, -(p[1] + miter[1] * inset * side));
      flow.push(distance, side);
    }
    if (i) {
      const k = (i - 1) * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, createWaterMaterial(time, { speed: course.speed }));
  mesh.receiveShadow = true;
  mesh.renderOrder = -16;
  return mesh;
}
