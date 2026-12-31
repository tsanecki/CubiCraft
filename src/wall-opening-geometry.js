import * as THREE from 'three';
import { sceneNode } from './scene-nodes.js';
import { openingKey } from './wall-openings.mjs';

export function wallOpeningFrame(innerFace, inward) {
  const along = new THREE.Vector3(inward.z, 0, -inward.x);
  const endpoints = innerFace.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const start = along.dot(endpoints[0]) < along.dot(endpoints[1]) ? endpoints[0] : endpoints[1];
  return { start, along, inward };
}

export function createWallOpening(opening, frame, wallPosition, thickness, name) {
  const { type, id, offset, sill, width, height, hinge, swing } = opening;
  const group = sceneNode(new THREE.Group(), openingKey(opening), { wallOpeningId: id });
  group.name = name;
  group.position.copy(frame.start).addScaledVector(frame.along, offset).sub(wallPosition);
  group.position.y += sill;
  group.rotation.y = Math.atan2(frame.inward.x, frame.inward.z);
  if (type === 'opening') return group;

  const frameMaterial = new THREE.MeshStandardMaterial({ color: type === 'door' ? 0xb8a38b : 0xe9edf0, roughness: 0.55 });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x4c5d6e, transparent: true, opacity: 0.7 });
  function box(parent, material, x, y, z, w, h, d) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial));
    parent.add(mesh);
    return mesh;
  }

  const jamb = Math.min(5, width / 8, height / 8);
  const frameDepth = Math.min(thickness, 8);
  const middle = -thickness / 2;
  for (const x of [jamb / 2, width - jamb / 2]) box(group, frameMaterial, x, height / 2, middle, jamb, height, frameDepth);
  box(group, frameMaterial, width / 2, height - jamb / 2, middle, width - 2 * jamb, jamb, frameDepth);
  if (type === 'window') box(group, frameMaterial, width / 2, jamb / 2, middle, width - 2 * jamb, jamb, frameDepth);

  const sash = new THREE.Group();
  const direction = hinge === 'left' ? 1 : -1;
  const sashWidth = width - 2 * jamb;
  const sashBottom = type === 'window' ? jamb : 0;
  const sashHeight = height - jamb - sashBottom;
  const sashDepth = Math.min(4, frameDepth);
  const inward = swing === 'in' ? 1 : -1;
  sash.position.set(direction === 1 ? jamb : width - jamb, sashBottom, middle + inward * (frameDepth - sashDepth) / 2);
  sash.rotation.y = -direction * inward * THREE.MathUtils.degToRad(40);
  group.add(sash);

  if (type === 'door') {
    const leaf = new THREE.MeshStandardMaterial({ color: 0xcbb59a, roughness: 0.6 });
    box(sash, leaf, direction * sashWidth / 2, sashHeight / 2, 0, sashWidth, sashHeight, sashDepth);
  } else {
    const rail = Math.min(jamb, sashWidth / 8, sashHeight / 8);
    for (const x of [rail / 2, sashWidth - rail / 2]) box(sash, frameMaterial, direction * x, sashHeight / 2, 0, rail, sashHeight, sashDepth);
    for (const y of [rail / 2, sashHeight - rail / 2]) box(sash, frameMaterial,
      direction * sashWidth / 2, y, 0, sashWidth - 2 * rail, rail, sashDepth);
    const glass = new THREE.MeshStandardMaterial({ color: 0x91c6df, transparent: true, opacity: 0.36, roughness: 0.12, depthWrite: false });
    const pane = box(sash, glass, direction * sashWidth / 2, sashHeight / 2, 0,
      sashWidth - 2 * rail, sashHeight - 2 * rail, Math.min(0.6, sashDepth));
    pane.userData.glazing = true;
  }
  return group;
}

// Empty openings have no renderable mesh. Use the cut volume for picking and selection.
export function openingBox({ width, height }, thickness) {
  return new THREE.Box3(new THREE.Vector3(0, 0, -thickness), new THREE.Vector3(width, height, 0));
}

export function pickRoomPart(raycaster, room, shows) {
  if (!room?.group.visible) return null;
  const surfaces = [], groups = new Map();
  let nearest = Infinity, result = null;
  room.group.updateWorldMatrix(true, true);
  const floor = room.group.children.find(node => node.userData.sceneNode?.key === 'floor');
  if (floor?.visible) surfaces.push(floor);
  for (const wall of room.walls) {
    if (!wall.mesh.visible || !shows(wall)) continue;
    surfaces.push(wall.mesh);
    for (const group of wall.mesh.children) {
      const id = group.userData.sceneNode?.wallOpeningId;
      if (!id || !group.visible) continue;
      group.traverseVisible(mesh => {
        if (mesh.isMesh) {
          surfaces.push(mesh);
          groups.set(mesh, group);
        }
      });
      const opening = room.wallOpenings.find(entry => entry.id === id);
      const ray = raycaster.ray.clone().applyMatrix4(group.matrixWorld.clone().invert());
      const point = ray.intersectBox(openingBox(opening, room.dimensions.wallThickness), new THREE.Vector3());
      if (point && ray.origin.distanceTo(point) < nearest) {
        nearest = ray.origin.distanceTo(point);
        result = group;
      }
    }
  }
  const hit = raycaster.intersectObjects(surfaces, false)[0];
  return hit && hit.distance < nearest ? groups.get(hit.object) ?? hit.object : result;
}
