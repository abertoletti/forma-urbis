import * as THREE from 'three';

export const atlasBackground = 0xf3eee4;

export function createGround(size) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color: 0xece4d4, roughness: 1 }));
  // The opaque ground is a backdrop. Its depth can hide nearly coplanar survey sheets.
  mesh.renderOrder = -100;
  mesh.material.depthWrite = false;
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

export function lightScene(scene) {
  const sun = new THREE.DirectionalLight(0xfff3df, 2.2);
  sun.position.set(-.75, 1, .56);
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0xb8ab94, 1.4), sun, sun.target);
  return sun;
}

export function resizeCamera(camera, width, height) {
  camera.aspect = width / height;
  camera.fov = camera.aspect < .8 ? 52 : camera.aspect < 1.2 ? 42 : 34;
  camera.updateProjectionMatrix();
}
