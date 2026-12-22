import * as THREE from 'three';
import { sceneNode } from './scene-nodes.js';
import { countertopProfile } from './countertop-profile.mjs';

export function createCountertop(data) {
  const { dimensions, position, rotation } = data;
  const profile = countertopProfile(dimensions);
  const shape = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: dimensions.length, steps: 1, bevelEnabled: false
  });
  // Extrude the [z,y] profile along X and center the length on the origin.
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(dimensions.length / 2, 0, 0);
  geometry.computeBoundingBox();
  const group = sceneNode(new THREE.Group(), 'root');
  const material = new THREE.MeshStandardMaterial({ color: 0xc3a17b, roughness: 0.8 });
  const mesh = sceneNode(new THREE.Mesh(geometry, material), 'board');
  mesh.name = 'Płyta blatu';
  mesh.userData.board = { key: 'board', axis: 'y' };
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25),
    new THREE.LineBasicMaterial({ color: 0x35414b, transparent: true, opacity: 0.7 })));
  group.add(mesh);
  group.position.set(position.x, position.y, position.z);
  group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  return { data, group };
}

export function disposeCountertop({ group }) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (material) resources.add(material);
  });
  for (const resource of resources) resource.dispose();
}
