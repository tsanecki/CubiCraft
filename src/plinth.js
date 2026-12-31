import * as THREE from 'three';
import { sceneNode } from './scene-nodes.js';

export function createPlinth(data) {
  const { dimensions, position, rotation, segments } = data;
  const group = sceneNode(new THREE.Group(), 'root');
  const material = new THREE.MeshStandardMaterial({ color: 0x608782, roughness: 0.8 });
  const outline = new THREE.LineBasicMaterial({ color: 0x35414b, transparent: true, opacity: 0.7 });
  let x = -dimensions.length / 2;
  for (const [index, length] of segments.entries()) {
    const key = 'segments/' + index;
    const geometry = new THREE.BoxGeometry(length, dimensions.height, dimensions.depth);
    const mesh = sceneNode(new THREE.Mesh(geometry, material), key);
    mesh.name = 'Odcinek cokołu ' + (index + 1);
    mesh.position.set(x + length / 2, dimensions.height / 2, 0);
    mesh.userData.board = { key, axis: 'z', grainRotated: data.rotatedGrain?.includes(key) };
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), outline));
    group.add(mesh);
    x += length;
  }
  group.position.set(position.x, position.y, position.z);
  group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  return { data, group };
}
