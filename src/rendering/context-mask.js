import * as THREE from 'three';
import { activePlan } from './footprints.js';

// One texture in city metres shared by roads, roofs, walls and their depth pass.
// Rasterize only when the set of occupied plans changes, never on a camera move.
export function createContextMask(objects, materials) {
  const records = [...objects.values()].filter(r => r.plans.length);
  if (!records.length || !materials.length) return () => {};
  const bounds = new THREE.Box2();
  for (const r of records) for (const p of r.plans) {
    for (const [x,y] of p.ring) bounds.expandByPoint(new THREE.Vector2(x,y));
  }
  bounds.expandByScalar(2);
  const {min, max} = bounds;
  const extent = bounds.getSize(new THREE.Vector2());
  const canvas = document.createElement('canvas');
  const scale = Math.min(5, 2048 / Math.max(extent.x, extent.y));
  canvas.width = Math.ceil(extent.x * scale);
  canvas.height = Math.ceil(extent.y * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, -scale, -min.x*scale, max.y*scale);
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  const region = new THREE.Vector4(min.x, max.y - canvas.height/scale, scale/canvas.width, scale/canvas.height);
  for (const mat of new Set(materials)) {
    const compile = mat.onBeforeCompile.bind(mat);
    const key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '-historical-footprints';
    mat.onBeforeCompile = (sh, renderer) => {
      compile(sh, renderer);
      sh.uniforms.uFootprints = {value:texture};
      sh.uniforms.uArea = {value:region};
      sh.vertexShader = 'varying vec2 vGroundPlan;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nvGroundPlan = (modelMatrix * vec4(transformed,1.0)).xz * vec2(1.,-1.);');
      sh.fragmentShader = 'uniform sampler2D uFootprints; uniform vec4 uArea; varying vec2 vGroundPlan;\n' + sh.fragmentShader.replace(
        '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec2 planUV = (vGroundPlan - uArea.xy) * uArea.zw;
        if (texture2D(uFootprints, planUV).a > .4) discard;`);
    };
  }
  let previous = [];
  return year => {
    const active = [];
    for (const r of records) if (r.occupies && r.container.visible) {
      for (const f of r.plans) if (activePlan(f,year)) active.push(f);
    }
    if (previous.length === active.length && previous.every((p,i) => active[i] === p)) return;
    previous = active;
    ctx.clearRect(min.x-1, min.y-1, extent.x+2, extent.y+2);
    ctx.lineWidth = Math.max(0.25, 1/scale);
    for (const {ring, holes} of active) {
      ctx.beginPath();
      for (const points of [ring,...holes]) {
        ctx.moveTo(...points[0]);
        for (const pt of points.slice(1)) ctx.lineTo(...pt);
        ctx.closePath();
      }
      ctx.fill('evenodd');
      ctx.stroke();
    }
    texture.needsUpdate = true;
  };
}
