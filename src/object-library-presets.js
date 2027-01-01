import * as THREE from 'three';
import { packMesh } from './external-object.js';
import { fixedLength } from './length-units.mjs';
import { disposeSceneObject } from './scene-nodes.js';
import { objectLibraryPresets } from './object-library-data.mjs';

function part(group, geometry, color, x, y, z) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function box(group, color, width, height, depth, x, y, z) {
  return part(group, new THREE.BoxGeometry(width, height, depth), color, x, y, z);
}

function cylinder(group, color, radius, length, x, y, z, segments = 24) {
  return part(group, new THREE.CylinderGeometry(radius, radius, length, segments), color, x, y, z);
}

function bowl(group, width, depth, height, color) {
  const profile = [[0, 0], [0.61, 0], [0.79, 0.14], [0.88, 0.55], [0.92, 0.94], [1, 0.94], [1, 1],
    [0.89, 1], [0.86, 0.65], [0.78, 0.27], [0.63, 0.11], [0, 0.11]];
  const surface = part(group, new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r * width / 2, y * height)), 48), color, 0, 0, 0);
  surface.scale.z = depth / width;
  cylinder(group, 0x697880, 2.2, 0.16, 0, 0.11 * height + 0.07, 0);
}

function oven(group, builtIn) {
  const [width, height, depth] = builtIn ? [59.5, 59.5, 55] : [46, 27, 35];
  const z = depth / 2;
  box(group, 0x565d62, width, height, depth, 0, height / 2, 0);
  const controls = builtIn ? 0 : width * 0.39;
  box(group, 0x262b30, width * (builtIn ? 0.98 : 0.74), height * 0.71, 0.3,
    builtIn ? 0 : -width * 0.12, height * (builtIn ? 0.36 : 0.5), z + 0.15);
  box(group, 0x343e48, width * (builtIn ? 0.8 : 0.62), height * 0.47, 0.2,
    builtIn ? 0 : -width * 0.12, height * 0.48, z + 0.4);
  box(group, 0x99a1a7, width * (builtIn ? 0.85 : 0.06), builtIn ? 1.8 : height * 0.52, 2,
    builtIn ? 0 : width * 0.24, height * (builtIn ? 0.69 : 0.5), z + 1);
  const dial = cylinder(group, 0xb7bec3, builtIn ? 2 : 1.6, 1.3, controls + (builtIn ? 18 : 0), height * (builtIn ? 0.88 : 0.38), z + 0.65);
  dial.rotation.x = Math.PI / 2;
  box(group, 0x1f2827, builtIn ? 12 : 5, 2.2, 0.3, controls, height * (builtIn ? 0.88 : 0.71), z + 0.15);
}

function fridge(group) {
  box(group, 0xa2adb5, 60, 185, 63, 0, 92.5, 0);
  box(group, 0xd1d8dd, 59.7, 126, 2.8, 0, 121.8, 32.9);
  box(group, 0xc3cdd5, 59.7, 58, 2.8, 0, 29, 32.9);
  for (const y of [81, 46]) box(group, 0x525b62, 1.8, 18, 3, -23.5, y, 35.8);
}

function pipe(group, color, radius, length, horizontal = false) {
  const inner = radius - Math.min(radius * 0.2, 0.35);
  const profile = [[inner, 0], [radius, 0], [radius, length], [inner, length], [inner, 0]];
  const mesh = part(group, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 32),
    color, 0, 0, 0);
  if (horizontal) {
    mesh.rotation.z = -Math.PI / 2;
    mesh.position.x = -length / 2;
  }
  return mesh;
}

function drain(group) {
  pipe(group, 0x858e91, 2, 8);
  pipe(group, 0xb9c0c4, 3.75, 0.35).position.y = 7.65;
  cylinder(group, 0x5e666c, 1.8, 0.15, 0, 7.85, 0);
  for (const x of [-1, 0, 1]) box(group, 0xb9c0c4, 0.3, 0.12, 2.5, x, 7.98, 0);
}

function valve(group) {
  pipe(group, 0xb19a63, 1.25, 9.5, true);
  cylinder(group, 0xbfaa75, 2.2, 3.8, 0, 0, 0, 6).rotation.z = Math.PI / 2;
  cylinder(group, 0xaa9063, 0.8, 2.8, 0, 1.8, 0, 6);
  box(group, 0xba392d, 6.5, 0.45, 1.1, 2.2, 3.15, 0);
}

function groheAngleValve(group) {
  const chrome = 0xc3c8ce;
  const profileMesh = (profile, segments = 48) =>
    new THREE.LatheGeometry(profile.map(([radius, axis]) => new THREE.Vector2(radius, axis)), segments);
  const alongWallAxis = (profile, color = chrome) => {
    const surface = part(group, profileMesh(profile), color, 0, 0, 0);
    surface.rotation.x = Math.PI / 2;
  };
  function thread(start, end, outlet) {
    const pitch = 0.1814;
    const turns = (end - start) / pitch;
    const segments = Math.ceil(turns * 24);
    const points = Array.from({ length: segments + 1 }, (_, step) => {
      const progress = step / segments, angle = progress * turns * 2 * Math.PI;
      return new THREE.Vector3(1.012 * Math.cos(angle), THREE.MathUtils.lerp(start, end, progress), 1.012 * Math.sin(angle));
    });
    const spiral = part(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, 0.034, 6),
      0xd5d9de, 0, 0, outlet ? 2.1 : 0);
    if (!outlet) spiral.rotation.x = Math.PI / 2;
  }

  // Coordinates in cm. Z = 0 is the wall face, Z = 5.8 the handle end.
  alongWallAxis([[1.04, 0], [2.67, 0], [2.75, 0.08], [2.75, 0.3],
    [2.66, 0.42], [1.19, 0.42], [1.04, 0.3], [1.04, 0]], 0xd1d5db);
  alongWallAxis([[0.7, -1.3], [0.96, -1.3], [1, -1.23], [1, 0.54],
    [1.03, 0.57], [1.03, 0.86], [0.98, 0.9], [0.69, 0.9], [0.69, -1.15], [0.7, -1.3]]);
  thread(-1.22, -0.02, false);
  alongWallAxis([[0, 0.57], [1.04, 0.57], [1.12, 0.65], [1.12, 0.82],
    [1.03, 0.9], [1.02, 1.13], [0.92, 1.31], [0.87, 1.61], [0.87, 3.31],
    [0.89, 3.4], [0.98, 3.53], [0.98, 3.72], [0.91, 3.82], [0, 3.82]]);
  part(group, profileMesh([[0, 0.61], [0.69, 0.61], [0.72, 0.77], [0.73, 1.02],
    [0.78, 1.2], [0.97, 1.38], [1, 1.48], [1, 2.15], [0.95, 2.2],
    [0.76, 2.2], [0.71, 2.12], [0.71, 1.56], [0.49, 1.39], [0, 1.39]]), chrome, 0, 0, 2.1);
  thread(1.49, 2.12, true);

  // The grip blends six flats into the round, bevelled face.
  const gripProfile = [[0, 3.68], [1.02, 3.68], [1.16, 3.78], [1.37, 4.02],
    [1.37, 5.36], [1.16, 5.67], [1.03, 5.8], [0, 5.8]];
  const grip = profileMesh(gripProfile, 72);
  const position = grip.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const angle = Math.atan2(position.getX(i), position.getZ(i));
    const side = THREE.MathUtils.euclideanModulo(angle, Math.PI / 3) - Math.PI / 6;
    const sixSided = position.getY(i) >= 3.78 && position.getY(i) <= 5.68;
    const radiusFactor = sixSided ? Math.min(0.98, Math.cos(Math.PI / 6) / Math.cos(side)) : 1;
    position.setX(i, position.getX(i) * radiusFactor);
    position.setZ(i, position.getZ(i) * radiusFactor);
  }
  grip.computeVertexNormals();
  part(group, grip, 0xcdd1d6, 0, 0, 0).rotation.x = Math.PI / 2;
}

const builders = {
  sink: group => bowl(group, 56, 48, 19, 0xb6c1c7),
  basin: group => bowl(group, 52, 40, 16, 0xf0f0eb),
  oven: group => oven(group, true),
  fridge,
  microwave: group => oven(group, false),
  drain,
  valve,
  'grohe-22032000': groheAngleValve,
  pipe: group => pipe(group, 0x848c94, 2.5, 25, true)
};
let models;

export function defaultLibraryObjects() {
  if (!models) models = Object.entries(objectLibraryPresets).map(([id, [name, category, materialId]]) => {
    const group = new THREE.Group();
    try {
      builders[id](group);
      const { bytes, span, ratio } = packMesh(group);
      const size = fixedLength(span);
      return { id, name, category, size, bytes, dimensions: ratio.toArray().map(value => value * size),
        ...(materialId && { materialId }) };
    } finally { disposeSceneObject({ group }); }
  });
  return models;
}
