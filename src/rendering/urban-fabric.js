import * as THREE from 'three';
import { installReplacementShader } from './building-replacements.js';
import { GLSL_FACADES, GLSL_ERAS } from './facades.js';
import { distancePolyline, simplifyLine } from './paths.js';

export const ROAD_WIDTHS = { 1: 13, 2: 10, 3: 7, 4: 5, 5: 3.5 };

export function createUrbanFabricDated(urbanFabric, excluded = new Set(), channels = [], channelRoadsThrough = -Infinity, contemporary = false, replacements = null) {
  // A dated snapshot represents complete buildings, including in its first displayed year.
  const growth = contemporary ? '1.0' : '0.25 + 0.75 * clamp((uYear - aYear) / 2.0, 0.0, 1.0)';
  // Keep the channel mask active until the old riverbed drains.
  const shaderUniforms = { uYear: { value: 3000 }, uChannel: { value: 0 } };
  const onOldChannel = (x, y) => (channels.some((a) => distancePolyline(x, y, a.line) < a.radius) ? 1 : 0);
  const onChannel = [];
  // Build the building geometry.
  const pos = [];
  const slots = replacements ? [] : null;
  const years = [];
  const heights = [];
  const variants = [];
  const axes = [];
  const centers = [];
  for (const e of urbanFabric.buildings) {
    if (excluded.has(`way/${e.id}`)) continue;
    const slot = replacements?.heads.get('way/' + e.id) ?? 0;
    const pts = [];
    for (let i = 0; i < e.a.length; i += 2) pts.push(new THREE.Vector2(e.a[i], e.a[i + 1]));
    if (pts.length < 3) continue;
    if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    if (pts[0].equals(pts.at(-1))) pts.pop();
    const h = e.h;
    // Align roof ridges with the longest edge and use the centroid to distinguish slopes.
    let long = 0;
    let axis = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[(i + 1) % pts.length];
      const l = pts[i].distanceTo(q);
      if (l > long) [long, axis] = [l, Math.atan2(-(q.y - pts[i].y), q.x - pts[i].x)];
      cx += pts[i].x / pts.length;
      cy += pts[i].y / pts.length;
    }
    const variant = ((Math.sin(e.id * 0.0131) * 43758.5453) % 1 + 1) % 1;
    const channel = onOldChannel(cx, cy);
    const tri = THREE.ShapeUtils.triangulateShape(pts, []);
    const push = (x, y, z) => {
      pos.push(x, y, z);
      years.push(e.year);
      if (slots) slots.push(slot);
      heights.push(h);
      variants.push(variant);
      axes.push(axis);
      centers.push(cx, -cy);
      onChannel.push(channel);
    };
    for (const [a, b, c] of tri) for (const k of [a, b, c]) push(pts[k].x, h, -pts[k].y);
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % pts.length];
      push(p0.x, 0, -p0.y), push(p1.x, 0, -p1.y), push(p1.x, h, -p1.y);
      push(p0.x, 0, -p0.y), push(p1.x, h, -p1.y), push(p0.x, h, -p0.y);
    }
  }
  const ge = new THREE.BufferGeometry();
  ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ge.setAttribute("aYear", new THREE.Float32BufferAttribute(years, 1));
  ge.setAttribute("aHeight", new THREE.Float32BufferAttribute(heights, 1));
  ge.setAttribute("aVariant", new THREE.Float32BufferAttribute(variants, 1));
  ge.setAttribute("aAxis", new THREE.Float32BufferAttribute(axes, 1));
  ge.setAttribute("aCenter", new THREE.Float32BufferAttribute(centers, 2));
  ge.setAttribute("aChannel", new THREE.Float32BufferAttribute(onChannel, 1));
  ge.computeVertexNormals();
  const materialBuildings = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  materialBuildings.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = shaderUniforms.uYear;
    sh.uniforms.uChannel = shaderUniforms.uChannel;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aYear;
attribute float aHeight;
attribute float aVariant;
attribute float aAxis;
attribute vec2 aCenter;
attribute float aChannel;
uniform float uYear;
uniform float uChannel;
varying float vHidden;
varying vec4 vBuilding; // anno, altezza, variante, asse
varying vec2 vCenter;
varying vec3 vPosEd;
varying vec3 vNormEd;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // Start at one quarter of full height so roofs do not coincide with the ground.
        float crescita = ${growth};
        transformed.y *= crescita;
        vHidden = (uYear < aYear || aChannel * uChannel > 0.5) ? 1.0 : 0.0;
        vBuilding = vec4(aYear, aHeight * crescita, aVariant, aAxis);
        vCenter = aCenter;
        vPosEd = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vNormEd = normalize(mat3(modelMatrix) * objectNormal);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vHidden;
varying vec4 vBuilding;
varying vec2 vCenter;
varying vec3 vPosEd;
varying vec3 vNormEd;
${GLSL_FACADES}
${GLSL_ERAS}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// Evaluate screen derivatives before discarding fragments.
vec2 tanEd = normalize(vec2(-vNormEd.z, vNormEd.x) + vec2(1e-5, 0.0));
float uEd = dot(vPosEd.xz, tanEd);
vec2 derEd = vec2(fwidth(uEd), fwidth(vPosEd.y));
vec2 dirEd = vec2(cos(vBuilding.w), sin(vBuilding.w));
float dsEd = fwidth(dot(vPosEd.xz, dirEd));
if (vHidden > 0.5) discard;
float annoEd = vBuilding.x;
float varEd = vBuilding.z;
if (vNormEd.y > 0.6) {
  float latoEd = dot(vPosEd.xz - vCenter, vec2(-dirEd.y, dirEd.x));
  float coppiEd = (annoEd < 1960.0 || varEd > 0.55) ? 1.0 : 0.0;
  diffuseColor.rgb = tettoF(vPosEd.xz, vBuilding.w, latoEd, coppiEd, varEd, dsEd);
} else {
  float persianeEd = (annoEd > 1650.0 && annoEd < 1965.0 && varEd < 0.7) ? 1.0 : 0.0;
  float mattoneEd = (annoEd < 1450.0 && varEd < 0.4) ? 1.0 : 0.0;
  diffuseColor.rgb = facciataF(muroEpoca(annoEd, varEd), uEd, vPosEd.y, vBuilding.y, derEd, finestreEpoca(annoEd), tipoEpoca(annoEd, varEd), mattoneEd, persianeEd, 0.0);
}`,
      );
  };
  materialBuildings.customProgramCacheKey = () => "urbanFabric-Buildings-Facades-" + growth;
  // Apply the same year mask when casting shadows.
  const materialShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  materialShadow.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = shaderUniforms.uYear;
    sh.uniforms.uChannel = shaderUniforms.uChannel;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aYear;
attribute float aChannel;
uniform float uYear;
uniform float uChannel;
varying float vHidden;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.y *= ${growth};
        vHidden = (uYear < aYear || aChannel * uChannel > 0.5) ? 1.0 : 0.0;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vHidden;`,
      )
      .replace(
        'void main() {',
        `void main() {
  if (vHidden > 0.5) discard;`,
      );
  };
  materialShadow.customProgramCacheKey = () => "urbanFabric-Shadow-" + growth;
  if (replacements) {
    ge.setAttribute('aReplacement',new THREE.Float32BufferAttribute(slots,1));
    installReplacementShader(materialBuildings,replacements.texture);
    installReplacementShader(materialShadow,replacements.texture);
  }
  const buildings = new THREE.Mesh(ge, materialBuildings);
  buildings.customDepthMaterial = materialShadow;
  buildings.castShadow = true;
  buildings.receiveShadow = true;
  buildings.frustumCulled = false;

  // Create a continuous ribbon for each street with limited miter joints.
  const sp = [];
  const sa = [];
  const ss = [];
  const sal = [];
  const indicesRoads = [];
  const sorted = [...urbanFabric.roads].sort((p, q) => q.c - p.c);
  for (const s of sorted) {
    const w = (ROAD_WIDTHS[s.c] ?? 6) / 2;
    const crossesOldChannel = s.year <= channelRoadsThrough;
    const k = Math.floor(s.a.length / 4) * 2;
    const channel = crossesOldChannel ? 0 : onOldChannel(s.a[k], s.a[k + 1]);
    const points = simplifyLine(Array.from({ length: s.a.length / 2 }, (_, i) => [s.a[2 * i], s.a[2 * i + 1]]), 0.45);
    if (points.length < 2) continue;
    const elevation = 0.11 + (5 - s.c) * 0.004;
    const first = sp.length / 3;
    let progression = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prior = points[Math.max(0, i - 1)];
      const succ = points[Math.min(points.length - 1, i + 1)];
      if (i > 0) progression += Math.hypot(p[0] - prior[0], p[1] - prior[1]);
      // Blend the normals of adjacent segments at each miter.
      const n = (q0, q1) => {
        const l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1;
        return [-(q1[1] - q0[1]) / l, (q1[0] - q0[0]) / l];
      };
      const n0 = n(prior, i > 0 ? p : succ);
      const n1 = n(i < points.length - 1 ? p : prior, succ);
      let m = [n0[0] + n1[0], n0[1] + n1[1]];
      const lm = Math.hypot(m[0], m[1]) || 1;
      m = [m[0] / lm, m[1] / lm];
      const cosine = Math.max(0.5, m[0] * n1[0] + m[1] * n1[1]); // al massimo il doppio della larghezza
      for (const side of [1, -1]) {
        sp.push(p[0] + (m[0] * w * side) / cosine, elevation, -(p[1] + (m[1] * w * side) / cosine));
        sa.push(s.year);
        ss.push(progression, w * side, w);
        sal.push(channel);
      }
      if (i > 0) {
        const [a0, b0, a1, b1] = [first + (i - 1) * 2, first + (i - 1) * 2 + 1, first + i * 2, first + i * 2 + 1];
        indicesRoads.push(a0, b0, b1, a0, b1, a1);
      }
    }
  }
  const gs = new THREE.BufferGeometry();
  gs.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  gs.setAttribute("aYear", new THREE.Float32BufferAttribute(sa, 1));
  gs.setAttribute("aRoad", new THREE.Float32BufferAttribute(ss, 3));
  gs.setAttribute("aChannel", new THREE.Float32BufferAttribute(sal, 1));
  gs.setIndex(indicesRoads);
  // Use an upward normal for the horizontal road surface.
  gs.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(sp.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const materialRoads = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
  materialRoads.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = shaderUniforms.uYear;
    sh.uniforms.uChannel = shaderUniforms.uChannel;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float aYear;
attribute vec3 aRoad;
attribute float aChannel;
uniform float uChannel;
flat varying float vYearRoad;
varying float vChannelRoad;
varying vec3 vRoad;
varying vec2 vPiantaRoad;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vYearRoad = aYear;
vChannelRoad = aChannel * uChannel;
vRoad = aRoad;
vPiantaRoad = (modelMatrix * vec4(transformed, 1.0)).xz;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
flat varying float vYearRoad;
varying float vChannelRoad;
varying vec3 vRoad;
varying vec2 vPiantaRoad;
uniform float uYear;
${GLSL_FACADES}`,
      )
      .replace(
        "#include <color_fragment>",
        `        #include <color_fragment>
        vec2 derStrada = vec2(fwidth(vRoad.x), fwidth(vRoad.y));
        if (uYear < vYearRoad || vChannelRoad > 0.5) discard;
        // Half-widths are multiples of 0.5 m. Avoid interpolation noise at sidewalk thresholds.
        float halfWidth = floor(vRoad.z * 2.0 + 0.5) * 0.5;
        diffuseColor.rgb = stradaF(vPiantaRoad, vRoad.x, vRoad.y, halfWidth, vYearRoad, uYear, derStrada);`,
      );
  };
  materialRoads.customProgramCacheKey = () => "urbanFabric-Roads-fondi";
  const roads = new THREE.Mesh(gs, materialRoads);
  roads.receiveShadow = true;
  roads.renderOrder = -5;
  roads.frustumCulled = false;
  return { buildings, roads, materialBuildings, materialRoads, shaderUniforms };
}
