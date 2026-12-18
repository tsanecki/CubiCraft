import * as THREE from 'three';
import { sceneNode } from './scene-nodes.js';

const wallColor = 0xc3d2e4;
const selectedWallColor = 0x65aef7;

export function createRoom(dimensions, hiddenWalls = []) {
  const { length, width, height, wallThickness, floorThickness } = dimensions;
  const outerLength = length + 2 * wallThickness;
  const outerWidth = width + 2 * wallThickness;

  const group = sceneNode(new THREE.Group(), 'root');
  group.name = 'Pomieszczenie';

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(outerLength, floorThickness, outerWidth),
    new THREE.MeshStandardMaterial({ color: 0xa58469, roughness: 0.9 })
  );
  floor.position.y = -floorThickness / 2;
  floor.name = 'Podłoga';
  group.add(sceneNode(floor, 'floor', { section: 'room' }));

  const walls = [
    { id: 'north', name: 'Ściana północna', span: outerLength, x: 0, z: -(width + wallThickness) / 2, alongX: true },
    { id: 'east', name: 'Ściana wschodnia', span: width, x: (length + wallThickness) / 2, z: 0, alongX: false },
    { id: 'south', name: 'Ściana południowa', span: outerLength, x: 0, z: (width + wallThickness) / 2, alongX: true },
    { id: 'west', name: 'Ściana zachodnia', span: width, x: -(length + wallThickness) / 2, z: 0, alongX: false }
  ].map(({ id, name, span, x, z, alongX }) => {
    const geometry = new THREE.BoxGeometry(
      alongX ? span : wallThickness,
      height,
      alongX ? wallThickness : span
    );
    const material = new THREE.MeshStandardMaterial({
      color: wallColor,
      roughness: 0.8,
      transparent: true,
      opacity: 0.5,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, height / 2, z);
    mesh.visible = !hiddenWalls.includes(id);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x94a9c5, transparent: true, opacity: 0.55 })
    );
    mesh.add(edges);
    group.add(sceneNode(mesh, 'walls/' + id, { wallId: id }));

    return { id, name, span, mesh };
  });

  return { dimensions, group, walls };
}

export function highlightWall(wall, selected) {
  wall.mesh.material.color.setHex(selected ? selectedWallColor : wallColor);
}

export function disposeRoom(room) {
  room.group.removeFromParent();
  room.group.traverse(({ geometry, material }) => {
    geometry?.dispose();
    material?.dispose();
  });
}
