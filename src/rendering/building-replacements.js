import { DataTexture, FloatType, RGBAFormat } from 'three';
import { contains } from './footprints.js';

// Each targeted building has a small list of rules. Store city-metre edges
// rather than rasterising narrow arches into a city-wide texture. Slot zero
// means that this building has no replacements. Never pass OSM IDs to GLSL.
export function buildingReplacements(scenes) {
  const heads = new Map(), bindings = [];
  const values = [0,0,0,0];
  for (const {scene} of scenes) for (const o of scene.objects) {
    if (o.point_marker) continue;
    for (const rule of o.baseReplacements ?? []) {
      const {way, ring = []} = rule;
      const slot = values.length / 4;
      bindings.push({key:scene.id + '/' + o.id, rule, slot});
      // Header: next rule for this way, number of edges (0 = whole),
      // active flag and padding. Each following texel is one edge.
      values.push(heads.get(way) ?? 0, ring.length, 0, 0);
      heads.set(way,slot);
      for (let i=0; i<ring.length; i++) values.push(...ring[i],...ring[(i+1)%ring.length]);
    }
  }
  if (!bindings.length) return null;
  const width = Math.min(1024,values.length/4), height = Math.ceil(values.length/(width*4));
  const data = new Float32Array(width*height*4);
  data.set(values);
  const texture = new DataTexture(data,width,height,RGBAFormat,FloatType);
  texture.needsUpdate = true;

  // CPU sight lines and the colour and depth shaders see the same rules.
  const active = new Map();
  function update(objects,year) {
    let changed = false;
    for (const {key,rule,slot} of bindings) {
      const r = objects.get(key);
      const enabled = Number(!!r?.occupies && r.container.visible &&
        year >= (rule.from ?? -Infinity) && year <= (rule.until ?? Infinity));
      if (data[4*slot+2] === enabled) continue;
      data[4*slot+2] = enabled;
      changed = true;
    }
    if (!changed) return;
    active.clear();
    for (const {rule,slot} of bindings) if (data[4*slot+2]) {
      if (!active.has(rule.way)) active.set(rule.way,[]);
      active.get(rule.way).push(rule);
    }
    texture.needsUpdate = true;
  }
  return {heads, update, active, texture};
}

export function replacedAt(rules,point) {
  return rules?.some(rule => !rule.ring || contains(point,rule.ring)) ?? false;
}

export function installReplacementShader(material, texture) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-way-replacements';
  material.onBeforeCompile = (shader,renderer) => {
    compile(shader,renderer);
    shader.uniforms.uReplacements = {value:texture};
    shader.vertexShader = `attribute float aReplacement;
      flat out int vReplacement;
      out vec2 vReplacementPoint;
    ` + shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vReplacement = int(aReplacement);
      vReplacementPoint = vec2(transformed.x,-transformed.z);`);
    shader.fragmentShader = `
      uniform highp sampler2D uReplacements;
      flat in int vReplacement;
      in vec2 vReplacementPoint;
      vec4 replacementEntry(int i) {
        int w = textureSize(uReplacements,0).x;
        return texelFetch(uReplacements,ivec2(i % w,i / w),0);
      }
      bool replaced(vec2 p) {
        int i = vReplacement;
        while (i > 0) {
          vec4 rule = replacementEntry(i);
          if (rule.z > 0.) {
            int edges = int(rule.y);
            if (edges == 0) return true;
            bool inside = false;
            for (int j=1; j<=edges; ++j) {
              vec4 e = replacementEntry(i+j);
              if ((e.y > p.y) != (e.w > p.y) &&
                  p.x < (e.z-e.x)*(p.y-e.y)/(e.w-e.y)+e.x) inside = !inside;
            }
            if (inside) return true;
          }
          i = int(rule.x);
        }
        return false;
      }
    ` + shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if (vReplacement > 0 && replaced(vReplacementPoint)) discard;`);
  };
}
