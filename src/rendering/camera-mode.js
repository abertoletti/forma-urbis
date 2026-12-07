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
