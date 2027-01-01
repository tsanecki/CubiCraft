import * as THREE from 'three';
import { sceneNode } from './scene-nodes.js';
import { machinedBoardGeometry } from './board-machining-geometry.js';
import { isEdgeFace } from './board-machining.mjs';
import { booleanBoardGeometry } from './solid-machining.mjs';

export function createBasicBoard(data) {
  const { dimensions: { length, width, thickness }, position, rotation } = data;
  const group = sceneNode(new THREE.Group(), 'root');
  const geometry = (data.booleanMachining?.length || data.machining?.some(op => isEdgeFace(op.face))) ? booleanBoardGeometry(data)
    : data.machining?.length ? machinedBoardGeometry(data.dimensions, data.machining)
    : new THREE.BoxGeometry(length, thickness, width);
  const material = new THREE.MeshStandardMaterial({ color: 0xc3a17b, roughness: 0.8 });
  const panel = sceneNode(new THREE.Mesh(geometry, material), 'panel');
  panel.name = 'Płyta';
  panel.position.y = thickness / 2;
  panel.userData.board = { key: 'panel', axis: 'y', grainRotated: data.rotatedGrain?.includes('panel'),
    stockSize: { x: length, y: thickness, z: width } };
  const outline = new THREE.LineBasicMaterial({ color: 0x35414b, transparent: true, opacity: 0.7 });
  panel.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), outline));
  group.add(panel);
  group.position.set(position.x, position.y, position.z);
  group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  return { data, group };
}
