import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fabricObstacles, frameWithContext } from './sightlines.js';
import { footprints, activePlan } from './footprints.js';
import { buildingReplacements } from './building-replacements.js';
import { createContextMask } from './context-mask.js';
import { occupiesGround } from '../time/engine.js';
import { finishes, hasEvidence, highlightPart, showDetail, minimumDetail, renderingStatus } from './fidelity.js';
import { atlasBackground, createGround, lightScene, resizeCamera } from './atlas-scene.js';
import { applyCameraMode, framePlace, framingRecords } from './camera-mode.js';
// Place the modern urban base and dated scenes in the same Three.js world. Each scene keeps its own local coordinate system.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createConstruction, createDust } from "./construction.js";
import { createFigures } from "./street-life.js";
import { stepTowards } from "../time/tracking.js";
import { GLSL_FACADES } from "./facades.js";
import { createChannelShift } from "./channel-shift.js";
import { surfaceRipples } from "./water.js";
import { geometryMapSheet, materialMapSheet } from "./map-sheets.js";
import { buildPart, locateParts, planRing, scaffoldFootprints, usesRoofMaterial } from "./shapes/index.js";
import { buildLayer, isLayerReference, resolveReferences } from "./references.js";
import { createUrbanSurface, URBAN_SURFACES } from "./urban-surfaces.js";
import { createUrbanFabricDated } from "./urban-fabric.js";
import { distancePolyline, ringInPoints } from "./paths.js";
import { createVegetation } from "./vegetation.js";

// Combine repeated details only when their material, time bounds and visibility agree.
function batchDetails(geometries) {
  const groups = new Map();
  for (const g of geometries) {
    const meta = g.userData.component;
    g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    g.userData.detailSize = Math.max(max.x-min.x, max.y-min.y, max.z-min.z);
    if (!meta.detail) {
      meta.detail = ['city','district','square','close'][minimumDetail(g,meta)];
    }
    const key = JSON.stringify([meta,Object.keys(g.attributes).sort(),!!g.index]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(g);
  }
  return [...groups.values()].map(group => {
    if (group.length === 1) return group[0];
    const g = mergeGeometries(group);
    g.userData.component = group[0].userData.component;
    g.userData.detailSize = Math.max(...group.map(item => item.userData.detailSize));
    return g;
  });
}

const COLORS = {
  urbanFabric: 0xdcd5c8,
  urbanFabricBorder: 0xb4a994,
  square: URBAN_SURFACES.square.color,
  park: URBAN_SURFACES.park.color,
  water: URBAN_SURFACES.water.color,
  border: 0x5b4a36,
  estimate: new THREE.Color(0.78, 0.5, 0.2),
  hypothesis: 0xd99a2b,
  outline: 0xb3261e,
};
const SPECIAL_MATERIALS = {
  water: { color: 0x8fb4c4, roughness: 0.35, metalness: 0.05 },
  ghiaia: { color: 0xd9cdb3, roughness: 1 },
  ruin: { color: 0xc9b9a0, roughness: 1 },
  brick: { color: 0xd8a98a, roughness: 0.95 },
};

/** Convert local east and north to world x and negative z. */
const P = (u, h, v) => new THREE.Vector3(u, h, -v);

/**
 * Create a viewer from the OSM city base, dated land-use editions, prepared scenes and the year-state function.
 * startYear is the first year of the city: roads dated to it may cross a former river channel.
 * fabricYear, when set, draws the anonymous fabric and vegetation as in that year
 * whatever the selected year (a contemporary base without dates).
 */
export function createView({ origin, container, compass, base, landUse, urbanFabric, vegetation, tramways, scenes, startYear = -Infinity, fabricYear = null, reducedMotion, onSelect, onPoint, getState, onEvent }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Reuse the shadow map while only the camera moves. Refresh it when the scene changes.
  renderer.shadowMap.autoUpdate = false;
  let shadowsDirty = true;
  let framesWithoutShadows = 0;
  let stateThisFrame = false;
  let stateInPrevious = false;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(atlasBackground);
  container.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', () => container.classList.add('graphics-lost'));
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    container.classList.remove('graphics-lost');
    shadowsDirty = dirty = true;
  });
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const world3d = new THREE.Scene();
  world3d.fog = new THREE.Fog(atlasBackground, 600, 2400);
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 12000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !reducedMotion;
  controls.minDistance = 40;
  controls.maxDistance = 3600;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
  controls.screenSpacePanning = false;

  // Use diffuse sky light and low southwest sunlight. Position shadows around the current framing.
  const sun = lightScene(world3d);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  function frameShadows(center, radius) {
    sun.target.position.copy(center);
    sun.position.copy(center).add(new THREE.Vector3(-0.75, 1, 0.56).multiplyScalar(Math.max(160, radius * 1.2)));
    Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 10, far: Math.max(500, radius * 4) });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = radius > 400 ? -0.002 : -0.0006;
    shadowsDirty = true;
    dirty = true;
  }

  world3d.add(createGround(9000));

  // The modern OSM base provides orientation.
  const excluded = new Set(scenes.flatMap((s) => s.excluded ?? []));
  // Keep waterways visible while the urban fabric layer can be toggled.
  const groupBase = new THREE.Group();
  const terrainGroup = new THREE.Group();
  world3d.add(groupBase, terrainGroup);
  const materialsBase = [];
  const maskMaterials = [];
  const layer = (rings, color, elevation, withBorder = false, group = groupBase) => {
    const surface = createUrbanSurface(rings, color, elevation, withBorder);
    if (!surface) return;
    const { mesh: m, lines } = surface;
    const material = m.material;
    m.receiveShadow = true;
    m.renderOrder = -20;
    group.add(m);
    materialsBase.push(material);
    if (lines.length) {
      const ml = new THREE.LineBasicMaterial({ color: COLORS.urbanFabricBorder, transparent: true });
      group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), ml));
      materialsBase.push(ml);
    }
    return material;
  };
  // Use dated vegetation to avoid showing modern parks before their first date.
  if (!vegetation) layer(base.parks.flatMap((p) => p.rings), COLORS.park, URBAN_SURFACES.park.elevation);
  layer(base.squares.flatMap((p) => p.rings), COLORS.square, URBAN_SURFACES.square.elevation);
  const materialWaterways = layer(base.waterways.flatMap((p) => p.rings), COLORS.water, URBAN_SURFACES.water.elevation, false, terrainGroup);
  // Identify parts of the present river channel that were once dry.
  const channelsNewItems = [];
  const shaderUniformsWaterways = { uDry: { value: 0 }, uWaterTime: { value: 0 }, uLine: { value: Array.from({ length: 24 }, () => new THREE.Vector2(1e6, 1e6)) }, uN: { value: 0 }, uRadius: { value: 0 } };
  if (materialWaterways) maskWaterways(materialWaterways, shaderUniformsWaterways);
  // Use the dated fabric for buildings and roads when available.
  if (!urbanFabric) {
    const start = materialsBase.length;
    layer(base.buildings.filter((_, i) => !excluded.has(base.buildings_id[i])), COLORS.urbanFabric, 0.08, true);
    maskMaterials.push(...materialsBase.slice(start));
  }
  // Hide buildings and roads occupying a former channel until the river moves.
  const channels = scenes.flatMap(({ scene }) => scene.objects.filter((o) => o.shift).map((o) => ({ line: o.geometry[0].line, radius: (o.shift.width_riverbed ?? o.geometry[0].width) / 2 + 4 })));
  const replacements = urbanFabric && buildingReplacements(scenes);
  const obstacles = fabricObstacles(urbanFabric, excluded);
  const dated = urbanFabric ? createUrbanFabricDated(urbanFabric, excluded, channels, startYear, fabricYear != null, replacements) : null;
  if (dated) {
    groupBase.add(dated.buildings, dated.roads);
    maskMaterials.push(dated.materialBuildings, dated.materialRoads, dated.buildings.customDepthMaterial);
    // Keep buildings opaque over historical maps so their silhouettes remain legible.
    materialsBase.push(dated.materialRoads);
  }
  // Trees and grass follow the same displayed year as the urban fabric.
  const vegetationDated = vegetation && dated ? createVegetation(vegetation, dated.shaderUniforms, (x, y) => (channels.some((at) => distancePolyline(x, y, at.line) < at.radius) ? 1 : 0)) : null;
  if (vegetationDated) {
    groupBase.add(vegetationDated.group);
    materialsBase.push(...vegetationDated.materials);
  }
  // Use the current street network as a faint reference when the dated layer is absent.
  if (base.roads?.length && !urbanFabric) {
    const points = [];
    for (const flat of base.roads) for (let i = 0; i + 3 < flat.length; i += 2) points.push(P(flat[i], 0.1, flat[i + 1]), P(flat[i + 2], 0.1, flat[i + 3]));
    const ml = new THREE.LineBasicMaterial({ color: 0xc9bca5, transparent: true });
    groupBase.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), ml));
    materialsBase.push(ml);
    maskMaterials.push(ml);
  }

  /** Find an OSM ring in the city base or the scene geometry, in city coordinates. */
  function ringsOsm(id, osmScene) {
    const find = (list) => list?.find((e) => e.osm === id);
    const e = find(base.references) ?? find(base.named_buildings) ?? find(base.waterways) ?? find(base.squares) ?? find(base.parks);
    if (e) return e.rings.map(ringInPoints);
    const s = find(osmScene?.elements);
    return s ? s.rings : [];
  }

  // Show period figures on dated roads at close range.
  let figures = urbanFabric && fabricYear == null ? createFigures({ world: world3d, roads: urbanFabric.roads, tramways: tramways?.lines ?? [], reducedMotion }) : null;

  // Build scene objects.
  const objects = new Map(); // chiave "scena/oggetto"
  const groupsScene = new Map();
  const pickabili = [];
  const dust = createDust(world3d);
  for (const { scene, osm } of scenes) {
    const rif = scene.reference ?? {};
    const theta = THREE.MathUtils.degToRad(rif.rotation_degrees ?? 0);
    const [ox, oy] = rif.position_city ?? [0, 0];
    const gScene = new THREE.Group();
    gScene.name = scene.id;
    gScene.rotation.y = -theta;
    gScene.position.set(ox, 0, -oy);
    world3d.add(gScene);
    groupsScene.set(scene.id, gScene);
    // Convert city coordinates into the scene reference frame for OSM footprints.
    const [c, s] = [Math.cos(theta), Math.sin(theta)];
    const fromCity = ([x, y]) => [(x - ox) * c - (y - oy) * s, (x - ox) * s + (y - oy) * c];

    for (const o of scene.objects) {
      if (!o.geometry) continue;
      const key = `${scene.id}/${o.id}`;
      const group = new THREE.Group();
      group.name = key;
      const hypothetical = o.rendering?.shape === "hypothetical";
      const special = SPECIAL_MATERIALS[o.material];
      const color = o.color ? Number.parseInt(o.color.slice(1), 16) : special?.color ?? 0xe8dcc6;
      const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
      const layer = o.material === "land_use" || o.material === "mapSheet";
      // Restrict picking to places and structures so flat terrain layers do not intercept clicks.
      const clickable = !layer && !o.shift && !["water", 'ghiaia'].includes(o.material) && !o.unselectable;
      const mat =
        o.material === "mapSheet"
          ? materialMapSheet(o.geometry[0], () => (dirty = true))
          : layer
            ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
            : o.facade && !hypothetical && !special
              ? monumentMaterial(color, o.facade, [plane])
              : materialBase(color, hypothetical, [plane], special);
      // Domes use a separate roofing material.
      const matDome = o.geometry?.some(usesRoofMaterial) ? materialBase(o.dome_color ? Number.parseInt(o.dome_color.slice(1), 16) : 0xb9775a, false, [plane]) : null;
      const shaderUniforms = { uElevation: { value: 1000 } };
      const matEstimate = materialConstruction(color, [plane], shaderUniforms, true);
      const matConstruction = materialConstruction(color, [plane], shaderUniforms, false);
      const matBorder = new THREE.LineBasicMaterial({ color: hypothetical ? 0x8a5a10 : COLORS.border, transparent: true, opacity: hypothetical ? 0.9 : special ? 0.25 : 0.45, clippingPlanes: [plane] });
      const matShell = new THREE.LineDashedMaterial({ color: 0xa8641c, dashSize: 1.2, gapSize: 0.9, transparent: true, opacity: 0.55 });
      const mesh = [];
      const surfaces = new Map();
      const marker = o.geometry[0]?.shape === 'marker';
      const documentary = new THREE.MeshStandardMaterial({color:0xc68942, side:THREE.DoubleSide, opacity:0.55, transparent:true, depthWrite:false, clippingPlanes:[plane]});
      const outside = o.attributes?.length ? documentary.clone() : null;
      if (outside) {
        outside.color.setHex(0xc66719);
        outside.opacity = 0.83;
      }
      const shell = new THREE.Group();
      let hMin = Infinity;
      let hMax = -Infinity;
      // Resolve external references first, then anchors relative to the object's plan.
      const primitives = o.shift ? [] : locateParts(resolveReferences(o.geometry, { ringsOsm: (id) => ringsOsm(id, osm).map((a) => a.map(fromCity)) }));
      let shift = null;
      if (o.shift) {
        shift = createChannelShift(o.geometry[0].line, o.geometry[0].width, o.shift.new_line.map(fromCity), o.shift.new_widths);
        for (const m of shift.mesh) {
          m.userData = { scene: scene.id, place: o.place_id, object: key };
          mesh.push(m);
          if (clickable) pickabili.push(m);
          group.add(m);
        }
        hMin = 0;
        hMax = 0.5;
        // Reveal the modern river segment when the water reaches it.
        for (const q of o.shift.new_line) if (channelsNewItems.length < 24) channelsNewItems.push(q);
        channelsNewItems.forEach(([x, y], i) => shaderUniformsWaterways.uLine.value[i].set(x, -y));
        shaderUniformsWaterways.uN.value = channelsNewItems.length;
        shaderUniformsWaterways.uRadius.value = Math.max(shaderUniformsWaterways.uRadius.value, ...(o.shift.new_widths ?? [[30, 30]]).flat()) + 12;
      }

      for (const prim of primitives) {
        if (prim.overlay === "outline") {
          for (const ring of prim.rings) {
            const g = new THREE.BufferGeometry().setFromPoints(ring.map(([u, v]) => P(u, prim.elevation ?? 0.4, v)));
            const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: COLORS.outline, dashSize: 2, gapSize: 1.2 }));
            line.computeLineDistances();
            group.add(line);
          }
          continue;
        }
        const groundLayer = isLayerReference(prim);
        const geometries = marker ? [new THREE.RingGeometry(1.05, 2.45, 32).rotateX(-Math.PI/2)
          .translate(prim.center[0], 0.32, -prim.center[1])] : groundLayer ? buildLayer(prim, { landUse, origin }) : buildPart(prim);
        for (let g of prim.shape === 'component' ? batchDetails(geometries) : geometries) {
          // Remove coincident bottom faces from ground-level volumes to prevent z-fighting when clipping construction.
          if (prim.h?.[0] != null && prim.h[0] <= 0.05 && !groundLayer) g = withoutBottom(g, prim.h[0]);
          g.computeBoundingBox();
          hMin = Math.min(hMin, g.boundingBox.min.y);
          hMax = Math.max(hMax, g.boundingBox.max.y);
          const dome = !groundLayer && usesRoofMaterial(prim);
          const component = g.userData.component;
          let surface = dome ? matDome : mat;
          if (marker) surface = new THREE.MeshBasicMaterial({color:0x9a481d, side:THREE.DoubleSide, depthTest:true, depthWrite:false, transparent:true});
          if (component?.material || component?.color) {
            const tint = component.color ?? finishes[component.material];
            const key = tint + component.material;
            if (!surfaces.has(key)) surfaces.set(key, materialBase(tint, hypothetical, [plane], {
              roughness:component.material === 'marble' ? 0.38 : 0.85, metalness:component.material === 'metal' ? 0.7 : 0,
            }));
            surface = surfaces.get(key);
          }
          const m = new THREE.Mesh(g, surface);
          m.userData.ownMaterial = surface;
          m.userData.component = component;
          m.userData.detail = minimumDetail(g, component, prim.shape);
          if (marker) m.renderOrder = 20;
          m.castShadow = !marker && !hypothetical && !special && !layer;
          // Give transparent layers a fixed drawing order with maps beneath the built-up area.
          if (o.material === "mapSheet") m.renderOrder = -30 + (prim.elevation ?? 0) * 100;
          else if (o.material === "land_use") m.renderOrder = -10 + (prim.elevation ?? 0);
          m.receiveShadow = true;
          m.userData = { ...m.userData, scene: scene.id, place: o.place_id, object: key };
          mesh.push(m);
          if (clickable) pickabili.push(m);
          group.add(m);
          if (layer || dome || marker) continue;
          const edges = new THREE.EdgesGeometry(g, 28);
          const lb = new THREE.LineSegments(edges, matBorder);
          if (hypothetical || o.dashed_border) {
            lb.material = new THREE.LineDashedMaterial({ color: hypothetical ? 0x8a5a10 : 0x4f6f7d, dashSize: 1.4, gapSize: 0.9, clippingPlanes: [plane] });
            lb.computeLineDistances();
          }
          group.add(lb);
          const li = new THREE.LineSegments(edges, matShell);
          li.computeLineDistances();
          shell.add(li);
          m.userData.edges = [lb,li];
        }
      }
      shell.visible = false;
      group.add(shell);
      // Provide the facade shader with the ridge, centre and building height in world coordinates.
      if (mat.userData.facade) {
        const rings = primitives.map(planRing).filter(Boolean);
        let long = 0;
        let axis = 0;
        let c = [0, 0];
        let n = 0;
        gScene.updateMatrixWorld(true);
        const W = (u, v) => P(u, 0, v).applyMatrix4(gScene.matrixWorld);
        for (const points of rings)
          for (let i = 0; i < points.length; i++) {
            const a = W(...points[i]);
            const b = W(...points[(i + 1) % points.length]);
            const l = a.distanceTo(b);
            if (l > long) [long, axis] = [l, Math.atan2(b.z - a.z, b.x - a.x)];
            c = [c[0] + a.x, c[1] + a.z];
            n++;
          }
        const f = mat.userData.facade;
        f.uRoofM.value.set(axis, c[0] / Math.max(1, n), c[1] / Math.max(1, n), f.tiles);
        f.uHeightM.value = Number.isFinite(hMax) ? hMax : 10;
      }
      // Use the parent group to toggle cutaway roofs and interiors.
      const container = new THREE.Group();
      container.add(group);
      container.visible = o.cutaway !== "show";
      gScene.add(container);

      // Prepare construction props for objects with building phases.
      let construction = null;
      if (o.mode === "growth" && o.construction !== false && o.phases.some((f) => f.type === "construction") && mesh.length) {
        const outlines = scaffoldFootprints(primitives, hMin);
        if (!outlines.length) for (const {ring} of footprints(primitives)) outlines.push({points:ring,closed:true,top:hMax});
        if (outlines.length) {
          construction = createConstruction({ footprints: outlines, hMin, hMax, config: o.construction ?? {}, reducedMotion });
          container.add(construction.group);
        }
      }
      gScene.updateMatrixWorld(true);
      const plans = layer || o.maskBase === false || o.shift || o.point_marker || (special && !o.maskBase && ['water','ghiaia'].includes(o.material))
        ? [] : footprints(primitives, scene.reference);
      // An unknown construction site has a ground reference, never a wireframe
      // of the finished monument. A study perimeter may opt out of clipping.
      const site = [];
      if (o.phases.some(p => p.type === 'openConstruction')) {
        const ink = new THREE.LineDashedMaterial({color:0x9c461d, dashSize:2.5, gapSize:1,
          depthTest:false, depthWrite:false, transparent:true});
        for (const plan of footprints(primitives)) for (const ring of [plan.ring,...plan.holes]) {
          const points = [...ring,ring[0]].map(([u,v]) => P(u,.22,v));
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),ink);
          line.computeLineDistances();
          line.renderOrder = 16;
          line.visible = false;
          line.userData = {scene:scene.id, place:o.place_id, object:key, site:true};
          if (clickable) pickabili.push(line);
          container.add(line);
          site.push({line,plan});
        }
      }
      let evidencePin = null;
      if (clickable && mesh.length) {
        const bounds = new THREE.Box3();
        for (const m of mesh) bounds.union(m.geometry.boundingBox);
        const center = bounds.getCenter(new THREE.Vector3());
        evidencePin = new THREE.Mesh(new THREE.CircleGeometry(2.6,20).rotateX(-Math.PI/2),
          new THREE.MeshBasicMaterial({color:0x28675d,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide}));
        evidencePin.position.copy(center).setY(0.35);
        evidencePin.visible = false;
        evidencePin.renderOrder = 20;
        evidencePin.userData = { scene:scene.id, place:o.place_id, object:key };
        container.add(evidencePin);
        pickabili.push(evidencePin);
      }
      let accuracy = null;
      if (o.survey?.horizontalAccuracy > 0 && evidencePin) {
        const radius = o.survey.horizontalAccuracy;
        accuracy = new THREE.Mesh(new THREE.RingGeometry(radius * 0.94,radius,64).rotateX(-Math.PI/2),
          new THREE.MeshBasicMaterial({color:0xc0702a,opacity:0.72,transparent:true,side:THREE.DoubleSide,depthTest:false,depthWrite:false}));
        accuracy.position.copy(evidencePin.position);
        accuracy.renderOrder = 19;
        accuracy.visible = false;
        container.add(accuracy);
      }
      objects.set(key, { site, accuracy, evidencePin, plans, documentary, outside, marker, environmental:layer || !!o.shift || ['water','ghiaia'].includes(o.material), data: o, scene: scene.id, layer: Boolean(scene.layer), container, group, mesh, mat: shift?.material ?? mat, matEstimate, matConstruction, shaderUniforms, matBorder, plane, shell, hMin, hMax, construction, shift, duration: o.shift?.duration_seconds ?? 0.9, yearEvent: o.shift ? o.phases.find((f) => f.type === "demolition")?.year : null, presence: null, center: centerObject(mesh) });
    }
  }

  const maskGround = createContextMask(objects, maskMaterials);
  function mask(year) {
    maskGround(year);
    replacements?.update(objects,year);
  }
  let fidelity = 'immersive';
  // Track the selected year with a damped display year.
  let selected = null;
  let isolated = null;
  let cutaway = false;
  let baseEnabled = true;
  let sheetMesh = null;
  let mapsVisible = true;
  let urbanFabricVisible = true;
  let activePresences = false;
  let displayYear = null;
  let yearTarget = null;
  function portA(year, immediate = false) {
    yearTarget = year;
    if (displayYear == null || immediate || reducedMotion) {
      displayYear = year;
      applyState(getState(year));
    }
    dirty = true;
  }

  function applyState(states) {
    for (const r of objects.values()) {
      const s = states[r.scene]?.objects[r.data.id];
      if (!s) continue;
      const mode = r.data.mode;
      const status = renderingStatus(r.data, s, states[r.scene].year);
      const unknown = s.condition === 'construction_unknown';
      r.current = s.condition !== 'inactive';
      const supported = hasEvidence(s,states[r.scene].year);
      r.filtered = fidelity === 'evidence' && (r.environmental || !status.documented || !supported);
      let outline = false;
      for (const {line,plan} of r.site) {
        line.visible = unknown && !r.filtered && activePlan(plan,states[r.scene].year);
        outline ||= line.visible;
      }
      if (r.evidencePin) r.evidencePin.visible = !r.environmental && (
        (supported && (r.filtered || !occupiesGround(s))) || (unknown && !r.filtered && !outline));
      r.occupies = !r.filtered && occupiesGround(s);
      const disputed = s.phase?.uncertainty?.year;
      const trace = fidelity === 'documentary' && s.condition === 'gone' && disputed && states[r.scene].year < disputed[1];
      r.shell.visible = !!trace;
      r.unknown = !!(unknown || trace);
      r.locatable = s.visible || r.unknown;
      for (const m of r.mesh) {
        const part = m.userData.component;
        m.userData.inPeriod = !part || (part.from <= states[r.scene].year && part.until >= states[r.scene].year);
        m.userData.active = !r.unknown && (!part || (m.userData.inPeriod &&
          !(fidelity === 'evidence' && part.illustrative)));
        if (!r.environmental && !r.marker) {
          const highlight = highlightPart(status,part,fidelity);
          m.material = highlight === 'outside' ? r.outside : highlight ? r.documentary : m.userData.ownMaterial;
        }
      }
      if (r.unknown || r.filtered) {
        r.group.visible = !!trace && !r.filtered;
        r.construction?.set(0,false,states[r.scene].year);
        r.presence = null;
        r.presenceTarget = 0;
        r.wasVisible = false;
        continue;
      }
      if (mode === "presence") {
        r.presenceTarget = s.visible ? 1 : 0;
        // Animate river events on forward transitions.
        if (r.shift && r.presence != null && r.presence !== r.presenceTarget) {
          const previous = r.presenceTarget > r.presence;
          const distant = yearTarget != null && Math.abs(yearTarget - r.yearEvent) > 25;
          if (previous || distant) {
            r.presence = r.presenceTarget;
            r.direction = 0;
            drawPresence(r);
            onEvent?.({ phase: "end", jump: true, key: `${r.scene}/${r.data.id}`, progress: 1 - r.presence });
            continue;
          }
        }
        // Apply the initial state immediately and honour reduced motion.
        if (r.presence == null || reducedMotion || s.condition === 'inactive' || r.inactive) {
          r.presence = r.presenceTarget;
          drawPresence(r);
        }
        r.inactive = s.condition === 'inactive';
        continue;
      }
      // Release a dust puff when an entire structure is demolished.
      if (r.wasVisible && !s.visible && s.condition !== 'inactive' && mode === "growth" && !reducedMotion && !r.layer && r.hMax - r.hMin > 1.5) dust.emit(r.center, Math.min(30, Math.max(4, (r.hMax - r.hMin) * 0.4)), r.hMax * 0.5);
      r.wasVisible = s.visible;
      r.group.visible = s.visible;
      if (mode === "growth") {
        const elevation = r.hMin + (r.hMax - r.hMin) * s.value;
        const construction = s.condition === "under_construction";
        r.plane.constant = s.value >= 0.999 ? 1000 : elevation;
        r.shaderUniforms.uElevation.value = construction ? elevation : 1000;
        if (construction) for (const m of r.mesh) m.material = (s.estimated || highlightPart(status,m.userData.component,fidelity)) ? r.matEstimate : r.matConstruction;
        r.shell.visible = construction;
        // Set up scaffolding at the first construction year while progress is still zero.
        r.construction?.set(elevation, construction, states[r.scene].year);
      } else if (mode === "opacity") {
        if (!s.visible) continue;
        const transparent = s.value < 0.999 || r.data.rendering?.shape === "hypothetical" || Boolean(r.data.opacity);
        const max = r.data.opacity ?? (r.data.rendering?.shape === "hypothetical" ? 0.3 : 1);
        r.mat.transparent = transparent;
        r.mat.opacity = max * s.value;
        r.mat.depthWrite = !transparent;
        r.matBorder.opacity = 0.45 * s.value;
        for (const m of r.mesh) m.castShadow = !transparent && !SPECIAL_MATERIALS[r.data.material];
      }
    }
    // Pass the displayed year to the shader so buildings and streets observe their dates.
    const yearState = Object.values(states)[0]?.year;
    mask(yearState);
    if (dated && yearState != null) dated.shaderUniforms.uYear.value = fabricYear ?? yearState;
    // Reduce the prominence of present-day context while historical maps are visible.
    let mapSheet = 0;
    for (const r of objects.values()) if (r.data.material === "mapSheet" && r.group.visible && mapsVisible) mapSheet = Math.max(mapSheet, r.mat.opacity);
    for (const m of materialsBase) m.opacity = 1 - 0.85 * mapSheet;
    for (const r of objects.values()) if (r.data.material === "land_use") r.mat.opacity *= 1 - 0.55 * mapSheet;
    highlight(selected);
    shadowsDirty = true;
    stateThisFrame = true;
    dirty = true;
  }

  function drawPresence(r) {
    r.presenceDrawn = r.presence;
    if (r.shift) {
      // A value of one places the river in the old channel, zero in its current channel.
      const progress = 1 - r.presence;
      r.shift.set(progress);
      if (dated) dated.shaderUniforms.uChannel.value = progress < 0.85 ? 1 : 0;
      r.group.visible = progress < 0.999;
      // Reveal the current river only after the new ribbon covers the transition area.
      shaderUniformsWaterways.uDry.value = 1 - THREE.MathUtils.smoothstep(progress, 0.8, 0.88);
      return;
    }
    const k = r.presence * r.presence * (3 - 2 * r.presence);
    r.group.visible = r.presence > 0.002;
    r.plane.constant = r.presence >= 1 ? 1000 : r.hMin + (r.hMax - r.hMin) * k;
    r.presenceDrawn = r.presence;
  }

  /** Animate discrete appearances and demolition around the historical state change. */
  function updatePresences(dt) {
    let active = false;
    for (const r of objects.values()) {
      if (r.data.mode !== "presence" || r.presence == null || r.filtered || r.unknown) continue;
      const before = r.presence;
      if (r.presence !== r.presenceTarget) {
        const direction = Math.sign(r.presenceTarget - r.presence);
        if (direction !== r.direction) {
          if (r.hMax - r.hMin > 1.5 && !r.layer) dust.emit(r.center, Math.max(3, Math.min(30, (r.hMax - r.hMin) * 0.15)), 3);
          r.direction = direction;
        }
        r.presence += (direction * dt) / r.duration;
        if ((direction > 0 && r.presence >= 1) || (direction < 0 && r.presence <= 0)) {
          r.presence = r.presenceTarget;
          r.direction = 0;
        }
        active = true;
      }
      if (before !== r.presence || r.presenceDrawn == null) drawPresence(r);
      if (r.shift && before !== r.presence) {
        const key = `${r.scene}/${r.data.id}`;
        if (before === 1) onEvent?.({ phase: "start", key, progress: 0, captions: r.data.shift.captions ?? [], year: r.yearEvent });
        onEvent?.({ phase: r.presence === 0 ? "end" : "progress", key, progress: 1 - r.presence });
      }
    }
    return active;
  }

  // Derive visibility from independent display choices. Leaving isolation
  // restores the user's current base, map and cutaway settings.
  function syncLayers() {
    terrainGroup.visible = !isolated && fidelity !== 'evidence';
    if (sheetMesh) sheetMesh.visible = terrainGroup.visible;
    groupBase.visible = urbanFabricVisible = terrainGroup.visible && baseEnabled;
    if (figures && !urbanFabricVisible) figures.group.visible = false;
    for (const r of objects.values()) {
      const matches = !isolated || r.scene + '/' + r.data.place_id === isolated;
      const section = r.data.cutaway;
      r.container.visible = matches && (section === 'show' ? cutaway : section !== 'hide' || !cutaway)
        && (r.data.material !== 'mapSheet' || mapsVisible);
    }
    if (displayYear != null) mask(displayYear);
    shadowsDirty = dirty = true;
  }

  function highlight(keyPlace) {
    selected = keyPlace;
    for (const r of objects.values()) {
      const active = keyPlace && `${r.scene}/${r.data.place_id}` === keyPlace;
      if (r.accuracy) r.accuracy.visible = !!active && fidelity === 'documentary' && r.locatable;
      for (const mat of [r.mat, r.matEstimate, r.matConstruction, r.documentary, r.outside, ...r.mesh.map(m => m.userData.ownMaterial).filter(Boolean)]) mat?.emissive?.setHex(active ? 0x1d3d66 : 0x000000);
    }
    dirty = true;
  }

  // Control the camera.
  let animationCamera = null;
  controls.addEventListener('start', () => { animationCamera = null; });
  /** Transform a camera from a scene reference frame to world coordinates. */
  function cameraScene(idScene, name) {
    const scene = scenes.find((s) => s.scene.id === idScene).scene;
    const c = scene.cameras[name] ?? scene.cameras.oblique;
    const g = groupsScene.get(idScene);
    g.updateMatrixWorld(true);
    return { position: new THREE.Vector3(...c.position).applyMatrix4(g.matrixWorld), target: new THREE.Vector3(...c.target).applyMatrix4(g.matrixWorld), overhead: name === "overhead", radius: c.radius_shadows ?? 170 };
  }
  /** Frame a place from its volumes or the declared label position. */
  function cameraPlace(idScene, keys, pointLabel, overhead = false, viewBearing, {front = false} = {}) {
    const box = new THREE.Box3();
    let markersOnly = true;
    const records = framingRecords(keys.map(k => objects.get(k)),front);
    for (const r of records) {
      if (!r.data.point_marker) markersOnly = false;
      r.group.updateMatrixWorld(true);
      for (const m of r.mesh) if (m.userData.inPeriod !== false) box.expandByObject(m);
    }
    if (box.isEmpty()) {
      const g = groupsScene.get(idScene);
      g.updateMatrixWorld(true);
      box.expandByPoint(P(pointLabel[0], 0, pointLabel[2]).applyMatrix4(g.matrixWorld));
      markersOnly = true;
    }
    const frame = framePlace(box,markersOnly,overhead,viewBearing);
    if (overhead || markersOnly || fidelity === 'evidence') return frame;
    if (records.some(r => r.unknown && r.current)) {
      const direction = frame.position.clone().sub(frame.target);
      const distance = direction.length();
      direction.y = Math.hypot(direction.x,direction.z)*1.6;
      frame.target.y = 0;
      frame.position.copy(frame.target).add(direction.setLength(distance));
      return frame;
    }
    if (isolated) return frame;
    return frameWithContext(frame,objects.values(),new Set(records),groupBase.visible ? obstacles : [],displayYear,fabricYear,replacements?.active);
  }

  function goTo({ position, target, overhead, radius, arrival = false }, immediate = false) {
    controls.maxPolarAngle = overhead ? 0.0001 : THREE.MathUtils.degToRad(84);
    controls.minPolarAngle = 0;
    controls.enableRotate = !overhead;
    frameShadows(target.clone().setY(0), radius);
    if (immediate || reducedMotion) {
      animationCamera = null;
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      dirty = true;
      return;
    }
    const duration = camera.position.distanceTo(position) > 600 ? 1400 : 800;
    animationCamera = {
      t0: performance.now(), duration: arrival ? 1500 : duration, arrival, elapsed: 0,
      from: camera.position.clone(), fromObj: controls.target.clone(), a: position, aObj: target,
    };
  }

  // Pick a structure by raycasting.
  const radius = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pressed = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (pressed = { x: e.clientX, y: e.clientY }));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 6) return;
    const hit = intersection(e);
    onSelect(hit?.object.userData ?? null);
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (e.buttons) return;
    const hit = intersection(e);
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    onPoint?.(hit?.object.userData.object);
  });
  renderer.domElement.addEventListener('pointerleave', () => onPoint?.(null));
  function intersection(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    radius.setFromCamera(pointer, camera);
    return radius.intersectObjects(pickabili, false).find((h) => {
      const r = objects.get(h.object.userData.object);
      if (h.object.userData.site || h.object === r.evidencePin) return r.container.visible && h.object.visible;
      if (!r.group.visible || !r.container.visible || !h.object.visible || r.data.unselectable) return false;
      if (r.data.mode === "opacity" && r.mat.opacity < 0.2) return false;
      return h.point.y <= r.plane.constant + 0.01;
    });
  }

  // Project HTML labels into screen space and filter them by viewing scale.
  const labels = [];
  const PRIORITY = { city: 0, mixed: 1, place: 2, nearby: 3 };
  function registerLabel(element, { scene: idScene, point: [u, h, v], objects: keys = [], scale = "place" }) {
    const g = groupsScene.get(idScene);
    g.updateMatrixWorld(true);
    const base = P(u, h, v).applyMatrix4(g.matrixWorld);
    // Cache growing objects whose height can move their label.
    const growth = keys.map((k) => objects.get(k)).filter((r) => r && r.data.mode === "growth");
    const et = { element, location:element.classList.contains('location-tag'), scene: idScene, base, point: base.clone(), h, growth, scale, priority: PRIORITY[scale], hidden: null, x: NaN, y: NaN, width: 0, height: 0, selected: false };
    element._label = et;
    labels.push(et);
  }
  /** Move an existing label to another point in its scene. */
  function moveLabel(element, [u, h, v]) {
    const et = element._label;
    if (!et) return;
    const g = groupsScene.get(et.scene);
    g.updateMatrixWorld(true);
    et.base.copy(P(u, h, v).applyMatrix4(g.matrixWorld));
    et.h = h;
    dirty = true;
  }
  /** Invalidate layout when a label changes text, visibility or selection. */
  function labelChanged(element) {
    const et = element._label;
    if (!et) return;
    et.width = 0;
    et.selected = et.location || element.classList.contains("selected");
    dirty = true;
  }
  function elevationLabel(et) {
    let elevation = -Infinity;
    for (const r of et.growth) if (r.group.visible || r.construction?.visible) elevation = Math.max(elevation, Math.min(r.plane.constant, r.hMax));
    return elevation === -Infinity ? et.h : Math.min(et.h, elevation + 6);
  }
  // Prioritise labels to avoid overlapping names on screen.
  const projected = new THREE.Vector3();
  const candidate = [];
  const occupied = [];
  const hide = (et, v) => {
    if (et.hidden === v) return;
    et.hidden = v;
    et.element.classList.toggle("outside-frame", v);
  };
  function updateLabels() {
    const w = renderer.domElement.clientWidth;
    const h = renderer.domElement.clientHeight;
    const distance = camera.position.distanceTo(controls.target);
    candidate.length = 0;
    for (const et of labels) {
      // Scene markers serve distant views. Show their internal labels on approach.
      const allowed = (!isolated || et.selected) && !et.element.hidden && (et.selected || (et.scale === "city" ? distance > 300 : et.scale === "place" ? distance < 900 : et.scale === "nearby" ? distance < 1300 : true));
      if (!allowed) {
        hide(et, true);
        continue;
      }
      et.point.copy(et.base).setY(elevationLabel(et));
      projected.copy(et.point).project(camera);
      if (!(projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05)) {
        hide(et, true);
        continue;
      }
      et.px = ((projected.x + 1) / 2) * w;
      et.py = ((1 - projected.y) / 2) * h;
      et.depth = projected.z;
      candidate.push(et);
    }
    // Give an already-visible label precedence at equal priority to reduce flicker.
    candidate.sort((p, q) => Number(q.selected) - Number(p.selected) || p.priority - q.priority || (p.hidden === false ? 0 : 1) - (q.hidden === false ? 0 : 1) || p.depth - q.depth);
    // Batch reads before writes to avoid repeated browser layout.
    for (const et of candidate) {
      if (!et.width) {
        et.width = et.element.offsetWidth || 80;
        et.height = et.element.offsetHeight || 22;
      }
    }
    occupied.length = 0;
    const tagTop = Math.min(115, h / 3);
    for (const et of candidate) {
      if (et.location) {
        // Connect the projected ground point to the margin without placing a symbol on a roof.
        const x = 14 + et.width / 2;
        const y = Math.min(h - 12, Math.max(tagTop + et.height, et.py - 38));
        const dx = et.px - x, dy = et.py - y;
        et.element.style.setProperty('--leader-length',Math.hypot(dx,dy) + 'px');
        et.element.style.setProperty('--leader-angle',Math.atan2(dy,dx) + 'rad');
        et.px = x;
        et.py = y;
      }
      const r0 = et.px - et.width / 2 - 2;
      const r1 = et.py - et.height - 10;
      const r2 = et.px + et.width / 2 + 2;
      const r3 = et.py;
      let available = true;
      if (!et.selected) {
        for (let i = 0; i < occupied.length; i += 4) {
          if (r0 < occupied[i + 2] && r2 > occupied[i] && r1 < occupied[i + 3] && r3 > occupied[i + 1]) {
            available = false;
            break;
          }
        }
      }
      hide(et, !available);
      if (!available) continue;
      occupied.push(r0, r1, r2, r3);
      if (!(Math.abs(et.px - et.x) <= 0.25 && Math.abs(et.py - et.y) <= 0.25)) {
        et.x = et.px;
        et.y = et.py;
        et.element.style.transform = `translate(${et.px.toFixed(1)}px, ${et.py.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }

  // Render frames on demand.
  let dirty = true;
  controls.addEventListener('change', () => {
    dirty = true;
    updateCompass();
  });
  // Project geographic north onto the screen for the compass.
  let rotationCompass = null;
  const verticalAxis = new THREE.Vector3();
  function updateCompass() {
    if (!compass) return;
    // Use the updated camera quaternion before the view matrix is refreshed.
    verticalAxis.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const degrees = -THREE.MathUtils.radToDeg(Math.atan2(verticalAxis.x, -verticalAxis.z));
    if (rotationCompass != null && Math.abs(degrees - rotationCompass) < 0.3) return;
    rotationCompass = degrees;
    compass.style.setProperty('--rot', `${degrees.toFixed(1)}deg`);
  }

  // The fixed camera orbits its target without panning.
  let modeCamera = "fixed";
  function setModeCamera(mode) {
    modeCamera = mode;
    applyCameraMode(controls, renderer.domElement, mode);
  }
  controls.addEventListener('end', () => {
    if (modeCamera !== "free") return;
    const d = camera.position.distanceTo(controls.target);
    frameShadows(controls.target.clone().setY(0), Math.min(1600, Math.max(160, d * 0.9)));
  });
  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    resizeCamera(camera, w, h);
    dirty = true;
  }
  new ResizeObserver(resize).observe(container);
  resize();

  const withConstruction = [...objects.values()].filter((r) => r.construction);
  let tPrior = performance.now();
  let waterFrame = 0;
  function cycle(t) {
    const dt = Math.min(0.1, Math.max(0, (t - tPrior) / 1000));
    tPrior = t;
    if (displayYear != null && displayYear !== yearTarget) {
      // Keep long jumps brief and settle exactly on the target year.
      displayYear = stepTowards(displayYear, yearTarget, dt);
      applyState(getState(displayYear));
    }
    activePresences = updatePresences(dt);
    if (activePresences) dirty = shadowsDirty = true;
    const distance = camera.position.distanceTo(controls.target);
    if (!reducedMotion && !document.hidden && distance < 1800) {
      waterFrame += dt;
      if (waterFrame >= 1 / 28) {
        shaderUniformsWaterways.uWaterTime.value += waterFrame;
        for (const r of objects.values()) if (r.shift && r.group.visible && r.container.visible) r.shift.scroll(waterFrame);
        waterFrame = 0;
        dirty = true;
      }
    }
    if (vegetationDated?.setDistance(distance)) shadowsDirty = dirty = true;
    let sitesInMotion = false;
    for (const r of withConstruction) {
      // Animate cranes and workers at distances where they can be seen.
      if (r.construction.visible && r.construction.update(distance < 900 ? t : 0, dt)) dirty = sitesInMotion = true;
    }
    if (dust.update(dt)) dirty = true;
    // Isolate incidental figure errors so the city can still render.
    try {
      if (figures && urbanFabricVisible && displayYear != null && figures.update({ year: displayYear, target: controls.target, distance, dt, t })) dirty = true;
    } catch (failure) {
      console.warn('Comparse disattivate:', failure);
      figures.group.visible = false;
      figures = null;
    }
    if (animationCamera) {
      // Shader work can stall the first few frames. Advance the arrival by at
      // most one eighth per draw so that a slow first frame cannot skip it.
      const elapsed = Math.max(0, t - animationCamera.t0);
      if (animationCamera.arrival) {
        animationCamera.elapsed += Math.min(elapsed, animationCamera.duration / 8);
        animationCamera.t0 = t;
      }
      const k = Math.min(1, (animationCamera.arrival ? animationCamera.elapsed : elapsed) / animationCamera.duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      camera.position.lerpVectors(animationCamera.from, animationCamera.a, e);
      controls.target.lerpVectors(animationCamera.fromObj, animationCamera.aObj, e);
      if (k >= 1) animationCamera = null;
      dirty = true;
    }
    controls.update();
    if (dirty) {
      world3d.fog.near = distance * 1.6;
      world3d.fog.far = distance * 4.5;
      // Refresh shadows for historical changes and throttle updates for decorative motion.
      framesWithoutShadows++;
      const timeInMotion = stateThisFrame && stateInPrevious;
      if ((shadowsDirty && (!timeInMotion || framesWithoutShadows >= 3)) || (sitesInMotion && framesWithoutShadows >= 8)) {
        renderer.shadowMap.needsUpdate = true;
        shadowsDirty = false;
        framesWithoutShadows = 0;
      }
      const focalLength = renderer.domElement.clientHeight * camera.projectionMatrix.elements[5] / 2;
      for (const r of objects.values()) {
        if (!r.group.visible) continue;
        const distance = Math.max(1,camera.position.distanceTo(r.center));
        let fallback = null, any = false;
        for (const m of r.mesh) {
          const pixels = (m.geometry.userData.detailSize ?? 0) * focalLength / distance;
          const data = m.userData;
          data.showDetail = showDetail(data.detail ?? 0,distance,pixels,data.showDetail);
          if (data.active !== false || (r.shell.visible && data.inPeriod)) {
            fallback ??= m;
            any ||= data.showDetail;
          }
        }
        for (const m of r.mesh) {
          const show = (!any && m === fallback) || m.userData.showDetail;
          const visible = show && m.userData.active !== false;
          if (visible !== m.visible) shadowsDirty = true;
          m.visible = visible;
          const [edges, shell] = m.userData.edges ?? [];
          if (edges) edges.visible = visible;
          if (shell) shell.visible = show && m.userData.inPeriod && (r.shell.visible || visible);
        }
      }
      renderer.render(world3d, camera);
      updateLabels();
      // Schedule another frame if the shadow map is still dirty.
      dirty = shadowsDirty;
    }
    stateInPrevious = stateThisFrame;
    stateThisFrame = false;
    requestAnimationFrame(cycle);
  }

  // Compile shaders in parallel before dismissing the loading screen.
  const ready = renderer
    .compileAsync(world3d, camera)
    .catch((failure) => console.warn('Compilazione anticipata non riuscita', failure))
    .then(() => {
      // Draw the first frame directly, including in an inactive tab.
      shadowsDirty = dirty = true;
      cycle(performance.now());
    });

  // Warm construction shaders before the first site becomes active.
  const first = withConstruction[0];
  if (first) {
    const warmup = [first.matEstimate, first.matConstruction].map((m) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), m);
      mesh.position.set(0, -50, 0);
      world3d.add(mesh);
      return mesh;
    });
    const after = () => {
      renderer.compile(world3d, camera);
      for (const mesh of warmup) {
        world3d.remove(mesh);
        mesh.geometry.dispose();
      }
    };
    (window.requestIdleCallback ?? ((f) => setTimeout(f, 400)))(after, { timeout: 1500 });
  }

  return {
    portA,
    /** Report whether an appearance, demolition or river transition is in progress. */
    get transitioning() {
      return activePresences;
    },
    get displayYear() {
      return displayYear;
    },
    highlight,
    goTo,
    cameraScene,
    cameraPlace,
    registerLabel,
    labelChanged,
    moveLabel,
    /** Return the camera distance from its target for navigation. */
    distance: () => camera.position.distanceTo(controls.target),
    /** Hide declared roofs and reveal interiors in cutaway mode. */
    /** Resolve after shader preparation and the first draw. */
    ready,
    setModeCamera,
    get modeCamera() {
      return modeCamera;
    },
    isolate(place) {
      isolated = place;
      syncLayers();
    },
    setFidelity(mode) {
      fidelity = mode;
      syncLayers();
      if (displayYear != null) applyState(getState(displayYear));
    },
    setCutaway(v) {
      cutaway = v;
      syncLayers();
    },
    showMaps(v) {
      shadowsDirty = true;
      mapsVisible = v;
      syncLayers();
      if (displayYear != null) applyState(getState(displayYear));
    },
    /** Lay a map sheet of the layer catalogue on the ground, or remove it with null. */
    setSheet(sheet) {
      if (sheetMesh) {
        world3d.remove(sheetMesh);
        sheetMesh.geometry.dispose();
        sheetMesh.material.map?.dispose();
        sheetMesh.material.dispose();
        sheetMesh = null;
      }
      if (sheet) {
        const part = { shape: 'mapSheet', file: sheet.url, bounds: sheet.bounds, ...(sheet.ink && { ink: sheet.ink }) };
        const material = materialMapSheet(part, () => (dirty = true));
        material.opacity = sheet.opacity ?? 0.85;
        sheetMesh = new THREE.Mesh(geometryMapSheet(part, origin), material);
        sheetMesh.renderOrder = -30;
        sheetMesh.visible = !isolated && fidelity !== 'evidence';
        world3d.add(sheetMesh);
      }
      shadowsDirty = dirty = true;
    },
    showBase(v) {
      baseEnabled = v;
      syncLayers();
    },
    // Expose the view for browser checks.
    _debug: { camera, controls, objects, renderer, groupsScene, world3d, drawPresence, cycle },
  };
}

/** Draw monument facades procedurally from world coordinates. */
const FACADES_TYPE = { palace: [0, [4.5, 4.2, 1.3, 2.4]], church: [3, [6, 7, 1.5, 4.2]], wall: [0, [4, 4, 0, 0]] };
function monumentMaterial(color, facade, clippingPlanes) {
  const [type, windows] = FACADES_TYPE[facade.type] ?? FACADES_TYPE.palace;
  const m = new THREE.MeshStandardMaterial({ color: facade.brick ? 0xb87358 : color, roughness: 0.92, side: THREE.DoubleSide, clippingPlanes });
  const f = {
    uWindowsM: { value: new THREE.Vector4(...(facade.windows ?? windows)) },
    uFacadeM: { value: new THREE.Vector4(type, facade.brick ? 1 : 0, facade.shutters ? 1 : 0, facade.arches ?? 0) },
    uRoofM: { value: new THREE.Vector4(0, 0, 0, 1) },
    uHeightM: { value: 10 },
    tiles: facade.roof === "plane" ? 0 : 1,
  };
  m.userData.facade = f;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uWindowsM: f.uWindowsM, uFacadeM: f.uFacadeM, uRoofM: f.uRoofM, uHeightM: f.uHeightM });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPosMon;\nvarying vec3 vNormMon;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPosMon = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNormMon = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vPosMon;
varying vec3 vNormMon;
uniform vec4 uWindowsM;
uniform vec4 uFacadeM;
uniform vec4 uRoofM;
uniform float uHeightM;
${GLSL_FACADES}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
vec3 muroM = diffuseColor.rgb;
vec2 tanM = normalize(vec2(-vNormMon.z, vNormMon.x) + vec2(1e-5, 0.0));
float uM = dot(vPosMon.xz, tanM);
vec2 derM = vec2(fwidth(uM), fwidth(vPosMon.y));
vec2 dirM = vec2(cos(uRoofM.x), sin(uRoofM.x));
float dsM = fwidth(dot(vPosMon.xz, dirM));
if (vNormMon.y > 0.6) {
  float latoM = dot(vPosMon.xz - uRoofM.yz, vec2(-dirM.y, dirM.x));
  diffuseColor.rgb = tettoF(vPosMon.xz, uRoofM.x, latoM, uRoofM.w, 0.35, dsM);
} else if (vNormMon.y > -0.5) {
  diffuseColor.rgb = facciataF(muroM, uM, vPosMon.y, uHeightM, derM, uWindowsM, uFacadeM.x, uFacadeM.y, uFacadeM.z, uFacadeM.w);
}`,
      );
  };
  m.customProgramCacheKey = () => "monumento-Facade";
  return m;
}

function materialBase(color, hypothetical, clippingPlanes, special) {
  return new THREE.MeshStandardMaterial({
    color: color,
    roughness: special?.roughness ?? 0.92,
    metalness: special?.metalness ?? 0,
    transparent: hypothetical,
    opacity: hypothetical ? 0.3 : 1,
    depthWrite: !hypothetical,
    side: THREE.DoubleSide,
    clippingPlanes,
  });
}

/** Shade construction volumes using world-space courses and the current clipping height. */
function materialConstruction(color, clippingPlanes, shaderUniforms, hatching) {
  const m = new THREE.MeshStandardMaterial({ color: color, roughness: 0.95, side: THREE.DoubleSide, clippingPlanes });
  const estimate = `vec3(${COLORS.estimate.r.toFixed(2)}, ${COLORS.estimate.g.toFixed(2)}, ${COLORS.estimate.b.toFixed(2)})`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uElevation = shaderUniforms.uElevation;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPosWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPosWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPosWorld;\nuniform float uElevation;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // Filter rows of masonry with screen derivatives to reduce aliasing.
        ${hatching ? `float sRiga = (vPosWorld.x - vPosWorld.z + vPosWorld.y * 1.4) * 0.42;
        float wRiga = fwidth(sRiga);
        float riga = smoothstep(0.62 - wRiga, 0.62 + wRiga, fract(sRiga));
        riga = mix(riga, 0.38, clamp(wRiga * 2.5 - 0.4, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, ${estimate}, riga * 0.38);` : ''}
        float sotto = uElevation - vPosWorld.y;
        float fresco = 1.0 - smoothstep(0.0, 1.1, sotto);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.975, 0.93), fresco * 0.7);
        float sFilare = vPosWorld.y / 0.55;
        float wFilare = fwidth(sFilare);
        float filare = mix(smoothstep(0.86 - wFilare, 0.86 + wFilare, fract(sFilare)), 0.14, clamp(wFilare * 2.5 - 0.4, 0.0, 1.0)) * step(sotto, 6.0);
        diffuseColor.rgb *= 1.0 - filare * 0.08;
        if (!gl_FrontFacing) diffuseColor.rgb *= vec3(0.86, 0.79, 0.7);`,
      );
  };
  m.customProgramCacheKey = () => (hatching ? "construction-Estimate" : "construction");
  return m;
}

/** Find the footprint centre and base elevation for dust particles. */
/** Remove horizontal triangles at a volume’s base elevation. */
function withoutBottom(geometry, base) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.attributes.position.array;
  const retained = [];
  for (let i = 0; i < pos.length; i += 9) {
    const plane = Math.abs(pos[i + 1] - base) < 0.01 && Math.abs(pos[i + 4] - base) < 0.01 && Math.abs(pos[i + 7] - base) < 0.01;
    if (!plane) for (let k = 0; k < 9; k++) retained.push(pos[i + k]);
  }
  if (retained.length === pos.length) return geometry;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(retained, 3));
  out.computeVertexNormals();
  return out;
}

/** Mask the part of the current water surface that could still be dry. */
function maskWaterways(material, shaderUniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shaderUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPianta;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvPianta = (modelMatrix * vec4(transformed, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vPianta;
uniform float uDry;
uniform float uWaterTime;
${surfaceRipples}
uniform vec2 uLine[24];
uniform int uN;
uniform float uRadius;
float distanzaAlveo(vec2 p) {
  // Keep present-day water visible beyond the endpoints of the shifted channel.
  vec2 a0 = uLine[0];
  vec2 a1 = uLine[1];
  vec2 z0 = uLine[0];
  vec2 z1 = uLine[1];
  for (int i = 1; i < 23; i++) {
    if (i + 1 >= uN) break;
    z0 = uLine[i];
    z1 = uLine[i + 1];
  }
  if (dot(p - a0, a1 - a0) < 0.0 || dot(p - z1, z1 - z0) > 0.0) return 1e9;
  float d = 1e9;
  for (int i = 0; i < 23; i++) {
    if (i + 1 >= uN) break;
    vec2 a = uLine[i];
    vec2 b = uLine[i + 1];
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    d = min(d, length(p - a - ab * t));
  }
  return d;
}`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
float secco = uDry > 0.0 ? uDry * (1.0 - smoothstep(uRadius - 10.0, uRadius, distanzaAlveo(vPianta))) : 0.0;
if (secco > 0.98) discard;`,
      )
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = riverSurface(diffuseColor.rgb, vPianta, uWaterTime);")
      .replace("#include <opaque_fragment>", "diffuseColor.a *= 1.0 - secco;\n#include <opaque_fragment>");
  };
}

function centerObject(mesh) {
  const box = new THREE.Box3();
  for (const m of mesh) box.expandByObject(m);
  return box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()).setY(box.min.y + 1);
}
