import * as THREE from 'three';

export function applyCameraMode(controls, canvas, mode) {
  const free = mode === "free";
  controls.enablePan = free;
  controls.zoomToCursor = free;
  controls.mouseButtons = free ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = free ? { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } : { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
  controls.enableRotate = true;
  canvas.dataset.mode = mode;
}

/** Keep the group overview unless the user specifically asks for a facade. */
export function framingRecords(records, front) {
  const current = records.filter(r => r && r.current !== false);
  if (!front) return current;
  const solids = current.filter(r => !r.data.point_marker && !r.unknown && !r.filtered &&
    r.container.visible && r.group.visible && r.mesh.some(m => m.userData.active !== false));
  return solids.length ? solids : current;
}

/** A marker locates a site, but its small mesh says nothing about the extent of the site. */
export function framePlace(box, markersOnly, overhead = false, viewBearing) {
  const center = box.getCenter(new THREE.Vector3());
  const dim = box.getSize(new THREE.Vector3());
  // Frame the surrounding streets for points. Keep the full extent of dispersed markers.
  const radius = Math.max(markersOnly ? 82 : 14, Math.hypot(dim.x, dim.z) / 2);
  const height = dim.y;
  // Keep the summit of tall, narrow buildings in view, including later additions.
  const target = new THREE.Vector3(center.x, height > 2 * radius ? center.y : Math.max(center.y, Math.min(height * 0.3, 12)), center.z);
  const distance = Math.max(91, radius * 4.1, height * 2.6);
  const azimuth = THREE.MathUtils.degToRad(viewBearing ?? 0);
  const direction = overhead ? new THREE.Vector3(0, 1, 0.0001)
    : viewBearing != null ? new THREE.Vector3(Math.sin(azimuth), markersOnly ? 1.33 : 0.35, -Math.cos(azimuth)).normalize()
    : new THREE.Vector3(-0.62, markersOnly ? 1 : 0.62, 0.48).normalize();
  return { position: target.clone().add(direction.multiplyScalar(distance)), target, overhead, radius: Math.max(110, radius * 3) };
}
