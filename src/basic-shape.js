import * as THREE from 'three';
import { basicShapeGeometry } from './solid-machining.mjs';
import { sceneNode } from './scene-nodes.js';

export function createBasicShape(data) {
  const { position, rotation } = data;
  const group = sceneNode(new THREE.Group(), 'root');
  const geometry = basicShapeGeometry(data);
  const material = new THREE.MeshStandardMaterial({ color: 0x7daac7, roughness: 0.75 });
  const mesh = sceneNode(new THREE.Mesh(geometry, material), 'shape');
  mesh.name = 'Bryła';
  const outline = new THREE.LineBasicMaterial({ color: 0x35414b, transparent: true, opacity: 0.7 });
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), outline));
  group.add(mesh);
  group.position.set(position.x, position.y, position.z);
  group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  return { data, group };
}
