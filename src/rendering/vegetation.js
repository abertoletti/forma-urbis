// Use dated ground surfaces for grass and woodland and instanced meshes for trees.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BLOCK = 900;

/** Create a unit tree with vertex colours. Scale it per instance. */
function prototypeTree(conical) {
  const trunk = new THREE.CylinderGeometry(0.035, 0.05, 0.42, 5, 1, true).translate(0, 0.21, 0);
  const crown = conical ? new THREE.ConeGeometry(0.24, 0.78, 7, 1).translate(0, 0.62, 0) : new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.92, 1).translate(0, 0.66, 0);
  const colorize = (g, c) => {
    const col = new THREE.Color(c);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [col.r, col.g, col.b]).flat(), 3));
    if (!g.index) return g;
    const expanded = g.toNonIndexed();
    g.dispose();
    return expanded;
  };
  // Lighten the crown toward the top.
  const g = colorize(crown, 0xffffff);
  const pos = g.attributes.position;
  const col = g.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - 0.35) / 0.65, 0, 1);
    col.setXYZ(i, 0.78 + 0.22 * t, 0.78 + 0.22 * t, 0.78 + 0.22 * t);
  }
  const t = colorize(trunk, 0x6b5440);
  // A red channel above one identifies trunk vertices independently of the species colour.
  const tc = t.attributes.color;
  for (let i = 0; i < tc.count; i++) tc.setXYZ(i, 2.0, 0.33, 0.25);
  const tree = mergeGeometries([t, g]);
  t.dispose();
  g.dispose();
  return tree;
}

function materialTrees(shaderUniforms, shadow = false) {
  const m = shadow ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = shaderUniforms.uYear;
    sh.uniforms.uChannel = shaderUniforms.uChannel;
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec4 aTree; // anno, taglia, specie (0–1), variazione (+2 se sul vecchio alveo)
uniform float uYear;
uniform float uChannel;
varying float vHiddenTree;
varying vec3 vSpecie;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float eta = uYear - aTree.x;
float alveoAlbero = step(1.5, aTree.w);
float variazioneAlbero = aTree.w - 2.0 * alveoAlbero;
// Keep the original riverbed clear until the river moves.
vHiddenTree = (eta < 0.0 || alveoAlbero * uChannel > 0.5) ? 1.0 : 0.0;
// A planted tree takes about twelve years to reach its mature size.
float crescita = clamp(0.25 + eta / 14.0, 0.0, 1.0);
transformed *= crescita;
vec3 verde = mix(vec3(0.43, 0.55, 0.30), vec3(0.30, 0.44, 0.27), aTree.z);
verde = mix(verde, vec3(0.52, 0.58, 0.33), variazioneAlbero * 0.5);
vSpecie = verde;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vHiddenTree;
varying vec3 vSpecie;`,
      )
      .replace(shadow ? 'void main() {' : "#include <color_fragment>", shadow ? 'void main() {\n  if (vHiddenTree > 0.5) discard;' : `#include <color_fragment>
if (vHiddenTree > 0.5) discard;
// The trunk marker bypasses the crown tint.
diffuseColor.rgb = vColor.r > 1.5 ? vec3(0.42, 0.33, 0.25) : vSpecie * vColor.r;`);
  };
  m.customProgramCacheKey = () => (shadow ? "trees-Shadow" : "trees");
  return m;
}

/** Show meadow and woodland surfaces from their respective dates. */
function surfaces(list, color, elevation, shaderUniforms) {
  const pos = [];
  const years = [];
  for (const { a, year } of list) {
    const pts = [];
    for (let i = 0; i < a.length; i += 2) pts.push(new THREE.Vector2(a[i], a[i + 1]));
    if (pts.length < 3) continue;
    if (pts[0].equals(pts.at(-1))) pts.pop();
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, [])) for (const p of [pts[i], pts[j], pts[k]]) pos.push(p.x, elevation, -p.y), years.push(year);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aYear", new THREE.Float32BufferAttribute(years, 1));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: color, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uYear = shaderUniforms.uYear;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aYear;\nvarying float vYearVegetation;\nvarying vec2 vPiantaVegetation;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvYearVegetation = aYear;\nvPiantaVegetation = position.xz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vYearVegetation;
varying vec2 vPiantaVegetation;
uniform float uYear;
float hashVerde(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float rumoreVerde(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashVerde(i), hashVerde(i + vec2(1.0, 0.0)), u.x), mix(hashVerde(i + vec2(0.0, 1.0)), hashVerde(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float etaVerde = uYear - vYearVegetation;
if (etaVerde < 0.0) discard;
// Add more grass detail at short viewing distances and fade it in over several years.
float chiazze = rumoreVerde(vPiantaVegetation * 0.12) * 0.6 + rumoreVerde(vPiantaVegetation * 0.9) * 0.4;
diffuseColor.rgb *= 0.86 + 0.24 * chiazze;
diffuseColor.a *= clamp(0.3 + etaVerde / 4.0, 0.0, 1.0);`);
  };
  m.customProgramCacheKey = () => "vegetation-Surfaces";
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = -18;
  mesh.frustumCulled = false;
  return { mesh, material: m };
}

/** The optional riverbed predicate identifies ground occupied by the former channel. */
export function createVegetation(vegetation, shaderUniforms, onOldChannel = () => 0) {
  const group = new THREE.Group();
  group.name = "vegetation";
  const lawns = surfaces(vegetation.lawns, 0x9fb47a, 0.045, shaderUniforms);
  const woods = surfaces(vegetation.woods, 0x7e9663, 0.05, shaderUniforms);
  group.add(lawns.mesh, woods.mesh);

  // Group trees into blocks.
  const blocks = new Map();
  const a = vegetation.trees;
  for (let i = 0; i < a.length; i += 4) {
    const k = `${Math.floor(a[i] / BLOCK)}:${Math.floor(a[i + 1] / BLOCK)}`;
    if (!blocks.has(k)) blocks.set(k, []);
    blocks.get(k).push(i);
  }
  const prototypes = [prototypeTree(false), prototypeTree(true)];
  const material = materialTrees(shaderUniforms);
  const shadow = materialTrees(shaderUniforms, true);
  const mesh = [];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const axisY = new THREE.Vector3(0, 1, 0);
  for (const indices of blocks.values()) {
    // Use roughly one conifer for every eight trees.
    for (const conical of [false, true]) {
      const chosen = indices.filter((i) => (Math.sin(a[i] * 3.1 + a[i + 1] * 1.7) * 43758.5 % 1 + 1) % 1 < 0.12 === conical);
      if (!chosen.length) continue;
      const im = new THREE.InstancedMesh(prototypes[conical ? 1 : 0], material, chosen.length);
      const data = new Float32Array(chosen.length * 4);
      chosen.forEach((i, n) => {
        const [x, y, year, cut] = [a[i], a[i + 1], a[i + 2], a[i + 3]];
        const h = 7 + cut * 9;
        const variation = ((Math.sin(x * 7.3 + y * 3.1) * 43758.5) % 1 + 1) % 1;
        q.setFromAxisAngle(axisY, variation * Math.PI * 2);
        m4.compose(new THREE.Vector3(x, 0, -y), q, new THREE.Vector3(h * (0.85 + variation * 0.3), h, h * (0.85 + variation * 0.3)));
        im.setMatrixAt(n, m4);
        data.set([year, cut, conical ? 1 : variation * 0.6, variation + 2 * onOldChannel(x, y)], n * 4);
      });
      im.geometry = im.geometry.clone();
      im.geometry.setAttribute("aTree", new THREE.InstancedBufferAttribute(data, 4));
      im.customDepthMaterial = shadow;
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      mesh.push(im);
      group.add(im);
    }
  }
  return {
    group,
    materials: [lawns.material, woods.material],
    /** Disable distant tree shadows when they are too small to resolve. */
    setDistance(distance) {
      const shadows = distance < 1100;
      if (mesh[0] && mesh[0].castShadow === shadows) return false;
      for (const m of mesh) m.castShadow = shadows;
      return true;
    },
  };
}
