import * as THREE from 'three';

export const id = 'mesh';

export function build({ vertices, faces }) {
  const g = new THREE.BufferGeometry();
  const coords = faces.flatMap(face => face.flatMap(i => {
    const [east, north, z] = vertices[i];
    return [east, z, -north];
  }));
  g.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  g.computeVertexNormals();
  return [g];
}
