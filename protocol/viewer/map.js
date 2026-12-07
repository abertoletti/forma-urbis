import { atlasBackground, createGround, lightScene, resizeCamera } from './src/rendering/atlas-scene.js';
import { applyCameraMode } from './src/rendering/camera-mode.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stageVolume } from "./protocol/viewer/staging.js";
import { addUrbanSurfaces, URBAN_SURFACES } from "./src/rendering/urban-surfaces.js";
import { createUrbanFabricDated, ROAD_WIDTHS } from "./src/rendering/urban-fabric.js";
import { createVegetation } from "./src/rendering/vegetation.js";
import { createWatercourse, watercourseVisible } from "./src/rendering/water.js";
import { geometryMapSheet, materialMapSheet, mapSheetExtent } from "./src/rendering/map-sheets.js";
import { configurationFor } from "./protocol/engine.mjs";

const COLORS = { normal: 0x637b72, selected: 0x247c76, works: 0xac7849 };
const pointsOf = g => g.type === "point" ? [g.position] : g.ring ?? g.points;

function limits(points) {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const [x, y] of points) {
    west = Math.min(west, x);
    east = Math.max(east, x);
    south = Math.min(south, y);
    north = Math.max(north, y);
  }
  return { center: [(east + west) / 2, (north + south) / 2], span: Math.max(east - west, north - south) };
}

function* extentPoints(geometries, fabric, extent, environment, origin) {
  for (const geometry of geometries) yield* pointsOf(geometry);
  if (environment.sheet) yield* mapSheetExtent(environment.sheet.bounds, origin);
  if (extent && (fabric || environment.vegetation)) {
    yield* extent;
    return;
  }
  for (const river of environment.rivers) yield* river.points;
  if (environment.vegetation) {
    const { trees, lawns, woods } = environment.vegetation;
    for (let i = 0; i < trees.length; i += 4) yield [trees[i], trees[i + 1]];
    for (const { a } of [...lawns, ...woods]) {
      for (let i = 0; i < a.length; i += 2) yield [a[i], a[i + 1]];
    }
  }
  for (const group of [fabric?.buildings, fabric?.roads]) {
    for (const feature of group ?? []) {
      for (let i = 0; i < feature.a.length; i += 2) yield [feature.a[i], feature.a[i + 1]];
    }
  }
}

function bounds(scene, fabric, extent, environment, origin) {
  const geometries = scene.objects.flatMap(o => [o, ...(o.configurations ?? [])].map(data => data.geometry));
  const areaBounds = limits(extentPoints(geometries, fabric, extent, environment, origin));
  if (!Number.isFinite(areaBounds.span)) return { center: [0, 0], radius: 12, height: 0 };
  let height = 0, width = 0;
  for (const geometry of geometries) {
    height = Math.max(height, geometry.height ?? 0);
    width = Math.max(width, geometry.width ?? 0);
  }
  return { ...areaBounds, radius: Math.max(12, areaBounds.span + width, height), height };
}

function shape(geom, scale, material) {
  if (geom.type === 'volume') {
    const ring = new THREE.Shape(geom.ring.map(([x, y]) => new THREE.Vector2(x, y)));
    const solid = new THREE.ExtrudeGeometry(ring, { depth: geom.height, bevelEnabled: false });
    solid.rotateX(-Math.PI / 2);
    return new THREE.Mesh(solid, material);
  }
  if (geom.type === "point") {
    const r = scale * .012;
    const point = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), material);
    point.position.set(geom.position[0], r, -geom.position[1]);
    return point;
  }
  const line = new THREE.Group();
  const h = Math.max(.03, geom.width * .04);
  for (const [i, [x, y]] of geom.points.entries()) {
    if (i > 0) {
      const [x0, y0] = geom.points[i - 1];
      const segment = new THREE.Mesh(new THREE.BoxGeometry(geom.width, h, Math.hypot(x - x0, y - y0)), material);
      segment.position.set((x0 + x) / 2, h / 2, -(y0 + y) / 2);
      segment.rotation.y = Math.atan2(x - x0, y0 - y);
      line.add(segment);
    }
    const joint = new THREE.Mesh(new THREE.CylinderGeometry(geom.width / 2, geom.width / 2, h, 12), material);
    joint.position.set(x, h / 2, -y);
    line.add(joint);
  }
  return line;
}

function color(state, selected) {
  if (state.condition === "under_construction" || state.condition === "under_demolition") return COLORS.works;
  return selected ? COLORS.selected : COLORS.normal;
}

function eventOverlay(area, select) {
  const overlay = document.createElement('div');
  overlay.className = 'event-overlay';
  area.append(overlay);
  return {
    add(name, id) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'event-pin';
      pin.textContent = 'Evento · ' + name;
      pin.addEventListener('click', () => select(id));
      overlay.append(pin);
      return pin;
    },
    clear() { overlay.replaceChildren(); },
  };
}

function positionPin(pin, x, y, width, height, visible) {
  pin.hidden = !visible || x < 0 || y < 0 || x > width || y > height;
  if (pin.hidden) return;
  pin.style.left = x + 'px';
  pin.style.top = y + 'px';
}

function createMap3d(area, renderer, select, origin) {
  const world = new THREE.Scene();
  world.background = new THREE.Color(atlasBackground);
  lightScene(world);
  const camera = new THREE.PerspectiveCamera(34, 1, .01, 100000);
  const controls = new OrbitControls(camera, renderer.domElement);
  const setMode = mode => applyCameraMode(controls, renderer.domElement, mode);
  setMode('fixed');
  controls.screenSpacePanning = false;
  let group, scale = 20, construction, phaseStaged, geometryStaged, idle, frame, context;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const objects = new Map();
  const events = eventOverlay(area, select);
  const projected = new THREE.Vector3();
  const waterTime = { value: 0 };
  const vegetationTime = { uYear: { value: 0 }, uChannel: { value: 0 } };
  let rivers = [], environment, lastFrame;
  function draw() {
    renderer.render(world, camera);
    document.getElementById('compass-rose').style.setProperty('--rot', controls.getAzimuthalAngle() * 180 / Math.PI + 'deg');
    const { clientWidth: width, clientHeight: height } = area;
    for (const { pin, anchor, event } of objects.values()) {
      projected.copy(anchor).project(camera);
      positionPin(pin, (projected.x + 1) * width / 2, (1 - projected.y) * height / 2, width, height,
        event && Math.abs(projected.z) <= 1);
    }
  }
  function clear() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    construction?.disposeResources();
    frame = construction = phaseStaged = geometryStaged = lastFrame = undefined;
  }
  function schedule() {
    const animated = !motion.matches && !document.hidden &&
      (construction || rivers.some(({ mesh, course }) => mesh.visible && course.speed !== 0));
    if (animated && frame === undefined) frame = requestAnimationFrame(animate);
    if (!animated && frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = lastFrame = undefined;
    }
  }
  function animate(t) {
    const dt = lastFrame === undefined ? 0 : Math.min(.08, (t - lastFrame) / 1000);
    frame = undefined;
    lastFrame = t;
    waterTime.value += dt;
    construction?.update(t, dt);
    draw();
    schedule();
  }
  document.addEventListener('visibilitychange', schedule);
  let lastState;
  motion.addEventListener('change', () => {
    if (lastState) update(...lastState);
  });
  function update(states, selection, contextYear, historicalYear) {
    lastState = [states, selection, contextYear, historicalYear];
    const waterYear = environment.modern ? contextYear : historicalYear;
    vegetationTime.uYear.value = environment.modern ? contextYear + 12 : historicalYear;
    for (const { mesh, course } of rivers) mesh.visible = watercourseVisible(course, waterYear);
    if (context) context.shaderUniforms.uYear.value = contextYear;
    let active, geometry, value;
    for (const s of states) {
      const entry = objects.get(s.id);
      const { anchor, material, object } = entry;
      const g = configurationFor(object, s).geometry;
      if (g !== entry.geometry) {
        if (entry.body) {
          entry.body.removeFromParent();
          entry.body.traverse(n => n.geometry?.dispose());
        }
        entry.body = shape(g, scale, material);
        entry.body.traverse(n => { n.userData.id = s.id; });
        group.add(entry.body);
        entry.geometry = g;
        const [cx, cy] = limits(pointsOf(g)).center;
        anchor.set(cx, 0, -cy);
      }
      const body = entry.body;
      body.visible = s.visible;
      if (g.type === 'volume') body.scale.y = s.value;
      material.color.setHex(color(s, s.id === selection));
      material.transparent = g.type !== 'volume' && s.value < 1;
      material.opacity = material.transparent ? s.value : 1;
      entry.event = s.events.length > 0;
      anchor.y = (g.height ?? 0) * s.value;
      if (s.id === selection && s.condition === "under_construction") {
        active = object.phases.find(f => f.id === s.phase && f.staging);
        geometry = g;
        value = s.value;
      }
    }
    if (active !== phaseStaged || geometry !== geometryStaged || idle !== motion.matches) {
      clear();
      idle = motion.matches;
      phaseStaged = active;
      geometryStaged = geometry;
      if (active) {
        construction = stageVolume(geometry, active.staging, idle);
        if (construction) group.add(construction.group);
      }
    }
    if (construction) {
      construction.set(geometry.height * value, true);
      construction.update(performance.now(), 10);

    }
    schedule();
    draw();
    return active && !construction ? 'Le dimensioni del volume richiedono la resa semplificata.' : '';
  }
  controls.addEventListener('change', draw);
  function resize() {
    const w = Math.max(1, area.clientWidth), h = Math.max(1, area.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    resizeCamera(camera, w, h);
    draw();
  }
  new ResizeObserver(resize).observe(area);
  let pressure;
  renderer.domElement.addEventListener('pointerdown', e => { pressure = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!pressure || !group || Math.hypot(e.clientX - pressure[0], e.clientY - pressure[1]) > 4) return;
    const box = renderer.domElement.getBoundingClientRect();
    const xy = new THREE.Vector2(2 * (e.clientX - box.left) / box.width - 1, 1 - 2 * (e.clientY - box.top) / box.height);
    const radius = new THREE.Raycaster();
    radius.setFromCamera(xy, camera);
    const active = [];
    for (const { body } of objects.values()) if (body.visible) active.push(body);
    const first = radius.intersectObjects(active)[0];
    if (first) select(first.object.userData.id);
  });
  let sceneCenter;
  function focus(id) {
    const entry = objects.get(id);
    const target = entry ? entry.anchor : sceneCenter;
    if (!target) return;
    const distance = entry ? Math.min(scale * 2.1, Math.max(70, limits(pointsOf(entry.geometry)).span * 2.5)) : scale * 2.1;
    camera.position.sub(controls.target).setLength(distance).add(target);
    controls.target.copy(target);
    controls.update();
    draw();
  }
  return {
    setMode, focus,
    instructions: 'Trascina per ruotare e usa la rotella per avvicinarti. Le etichette indicano gli eventi dell’anno.',
    prepare(scene, fabric, extent, layers) {
      clear();
      environment = layers;
      lastState = null;
      if (group) {
        world.remove(group);
        const materials = new Set();
        group.traverse(node => {
          node.geometry?.dispose();
          if (node.material) materials.add(node.material);
          if (node.customDepthMaterial) materials.add(node.customDepthMaterial);
        });
        for (const material of materials) {
          material.map?.dispose();
          material.dispose();
        }
      }
      objects.clear();
      events.clear();
      group = new THREE.Group();
      world.add(group);
      context = fabric ? createUrbanFabricDated(fabric) : null;
      if (fabric?.surfaces) addUrbanSurfaces(group, fabric.surfaces);
      if (context) group.add(context.buildings, context.roads);
      if (layers.vegetation) group.add(createVegetation(layers.vegetation, vegetationTime).group);
      rivers = layers.rivers.map(course => ({ course, mesh: createWatercourse(course, waterTime) }));
      for (const { mesh } of rivers) group.add(mesh);
      waterTime.value = 0;
      if (layers.sheet) {
        const current = group;
        const material = materialMapSheet(layers.sheet, () => { if (group === current) draw(); });
        material.opacity = layers.sheet.opacity ?? .85;
        const sheet = new THREE.Mesh(geometryMapSheet(layers.sheet, origin), material);
        sheet.renderOrder = -30;
        group.add(sheet);
      }
      const { center: [x, y], radius, height } = bounds(scene, fabric, extent, layers, origin);
      scale = radius;
      const ground = createGround(Math.max(9000, scale * 12));
      ground.position.set(x, -.1, -y);
      group.add(ground);
      controls.minDistance = Math.min(40, scale * .25);
      controls.maxDistance = Math.max(3600, scale * 6);
      for (const o of scene.objects) {
        const material = new THREE.MeshStandardMaterial({ roughness: .88 });
        const pin = events.add(o.name, o.id);
        objects.set(o.id, { pin, anchor: new THREE.Vector3(), material, object: o });
      }
      camera.position.set(x + scale, scale * 1.15 + height * .25, -y + scale * 1.4);
      camera.zoom = 1;
      camera.near = Math.max(.001, scale / 10000);
      camera.far = scale * 100;
      controls.target.set(x, height * .25, -y);
      sceneCenter = controls.target.clone();
      controls.update();
      resize();
    },
    update,
  };
}

// Plan view in metres with north up, available without WebGL.
function createPianta(area, select, origin) {
  const canvas = document.createElement('canvas');
  area.replaceChildren(canvas);
  const ctx = canvas.getContext('2d');
  const events = eventOverlay(area, select);
  let pins = [];
  let scene, areaBounds, states, selection, context, contextYear, historicalYear, environment, image;
  function draw() {
    if (!states || !ctx) return;
    const w = area.clientWidth, h = area.clientHeight;
    const pixel = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * pixel);
    canvas.height = Math.round(h * pixel);
    ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
    const k = .8 * Math.min(w, h) / areaBounds.radius;
    const screen = ([x, y]) => [w / 2 + (x - areaBounds.center[0]) * k, h / 2 - (y - areaBounds.center[1]) * k];
    function trace(feature) {
      ctx.beginPath();
      ctx.moveTo(...screen(feature.a.slice(0, 2)));
      for (let i = 2; i < feature.a.length; i += 2) ctx.lineTo(...screen(feature.a.slice(i, i + 2)));
    }
    if (image?.complete && image.naturalWidth) {
      const [[x, bottom], [right, y]] = mapSheetExtent(environment.sheet.bounds, origin);
      const [left, top] = screen([x, y]);
      const [end, base] = screen([right, bottom]);
      ctx.globalAlpha = environment.sheet.opacity ?? .85;
      ctx.drawImage(image, left, top, end - left, base - top);
      ctx.globalAlpha = 1;
    }
    if (context) {
      for (const surface of context.surfaces ?? []) {
        trace(surface);
        ctx.fillStyle = '#' + URBAN_SURFACES[surface.kind].color.toString(16).padStart(6, '0');
        ctx.fill();
      }
      ctx.strokeStyle = '#b7aa96';
      ctx.fillStyle = '#c9b9a2';
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const road of context.roads) {
        if (road.year > contextYear) continue;
        trace(road);
        ctx.lineWidth = Math.max(1, k * ROAD_WIDTHS[road.c]);
        ctx.stroke();
      }
      for (const building of context.buildings) {
        if (building.year > contextYear) continue;
        trace(building);
        ctx.fill();
      }
    }
    const year = environment.modern ? contextYear : historicalYear;
    for (const river of environment.rivers) {
      if (!watercourseVisible(river, year)) continue;
      trace({ a: river.points.flat() });
      ctx.strokeStyle = '#6bafbf';
      ctx.lineWidth = Math.max(1, k * river.width);
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.stroke();
    }
    if (environment.vegetation) {
      const { trees, lawns, woods } = environment.vegetation;
      for (const [areas, color] of [[lawns, '#9fb47a'], [woods, '#7e9663']]) {
        ctx.fillStyle = color;
        for (const item of areas) if (item.year <= year) { trace(item); ctx.fill(); }
      }
      ctx.fillStyle = '#638351';
      for (let i = 0; i < trees.length; i += 4) {
        if (trees[i + 2] > year) continue;
        ctx.beginPath();
        ctx.arc(...screen([trees[i], trees[i + 1]]), Math.max(1.2, k * (1.4 + trees[i + 3] * 2.2)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const [i, o] of scene.objects.entries()) {
      const s = states[i];
      const g = configurationFor(o, s).geometry;
      const points = pointsOf(g);
      const [x, y] = screen(limits(points).center);
      if (s.visible) {
        ctx.fillStyle = ctx.strokeStyle = '#' + color(s, s.id === selection).toString(16).padStart(6, '0');
        ctx.globalAlpha = .35 + .65 * s.value;
        ctx.beginPath();
        if (g.type === "point") ctx.arc(x, y, 4, 0, 2 * Math.PI);
        else for (const [j, p] of points.entries()) {
          const xy = screen(p);
          if (j === 0) ctx.moveTo(...xy);
          else ctx.lineTo(...xy);
        }
        if (g.type === "line") {
          ctx.lineWidth = Math.max(1, k * g.width);
          ctx.lineCap = ctx.lineJoin = 'round';
          ctx.stroke();
        } else ctx.fill();
        ctx.globalAlpha = 1;
      }
      positionPin(pins[i], x, y, w, h, s.events.length > 0);
    }
  }
  new ResizeObserver(draw).observe(area);
  return {
    instructions: 'Pianta dall’alto, nord in alto. Le etichette indicano gli eventi dell’anno.',
    prepare(nextScene, fabric, extent, layers) {
      scene = nextScene;
      events.clear();
      pins = scene.objects.map(o => events.add(o.name, o.id));
      context = fabric;
      environment = layers;
      areaBounds = bounds(scene, fabric, extent, layers, origin);
      states = null;
      image = layers.sheet ? new Image() : undefined;
      if (image) {
        image.onload = draw;
        image.src = layers.sheet.file;
      }
    },
    update(newItems, id, year, historical) {
      states = newItems; selection = id; contextYear = year; historicalYear = historical; draw();
    },
  };
}

export function createMap(area, select, origin) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) return createPianta(area, select, origin);
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  area.replaceChildren(canvas);
  return createMap3d(area, renderer, select, origin);
}
