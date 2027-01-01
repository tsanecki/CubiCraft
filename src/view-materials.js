import * as THREE from 'three';

import { inheritedMaterial } from './material-assignments.js';
import { boardGrainAxes } from './board-grain.mjs';
import { viewFinish } from './view-library.js';

export function surfaceSlot(object) {
  const key = object.userData.sceneNode?.key;
  if (key === 'floor') return 'floor';
  if (object.userData.sceneNode?.wallId) return 'wall';
  const board = object.userData.board;
  if (!board) return null;
  if (board.key === 'board') return 'worktop';
  return board.key.startsWith('fronts/') ? 'front' : 'body';
}

function mappedGeometry(original, wallAlong) {
  const geometry = original.clone();
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const horizontal = Math.abs(normal.getY(i)) > 0.7;
    if (wallAlong) {
      const [x, z] = wallAlong;
      const along = x * position.getX(i) + z * position.getZ(i);
      const across = -z * position.getX(i) + x * position.getZ(i);
      const end = Math.abs(x * normal.getX(i) + z * normal.getZ(i)) > 0.7;
      uv.setXY(i, end ? across : along, horizontal ? across : position.getY(i));
      continue;
    }
    const side = Math.abs(normal.getX(i)) > 0.7;
    uv.setXY(i, (side ? position.getZ(i) : position.getX(i)),
      (horizontal ? position.getZ(i) : position.getY(i)));
  }
  return geometry;
}

// Resources are shared between panels, but never replace a source material or
// add nodes to the project. Dispose derivatives when their source is replaced.
function derived() {
  const cache = new WeakMap();
  return (source, key, build) => {
    if (!cache.has(source)) {
      const variants = new Map();
      cache.set(source, variants);
      source.addEventListener('dispose', () => {
        for (const resource of variants.values()) resource.dispose();
        variants.clear();
      });
    }
    const variants = cache.get(source);
    if (!variants.has(key)) variants.set(key, build());
    return variants.get(key);
  };
}

const geometryFor = derived();
const materialFor = derived();
const depth = new THREE.MeshBasicMaterial({
  colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 3
});
const solid = new THREE.LineBasicMaterial({ color: 0xc9dff5, depthWrite: false });
const frontOutline = new THREE.LineBasicMaterial({ color: 0x35414b, depthWrite: false });
const masked = new THREE.LineDashedMaterial({
  color: 0x93afca, transparent: true, opacity: 0.45, depthWrite: false,
  depthFunc: THREE.GreaterDepth, dashSize: 4, gapSize: 4
});

function mappedBoardGeometry(mesh, board) {
  const geometry = mesh.geometry.clone();
  const { position, normal, uv } = geometry.attributes;
  const axes = ['x', 'y', 'z'];
  const [height, width] = boardGrainAxes(board).map(axis => axes.indexOf(axis));
  const thickness = axes.indexOf(board.axis);
  for (let i = 0; i < position.count; i++) {
    const along = Math.abs(normal.getComponent(i, height));
    const across = Math.abs(normal.getComponent(i, width));
    const face = Math.abs(normal.getComponent(i, thickness));
    const u = across > face && across >= along ? thickness : width;
    const v = along > face && along > across ? thickness : height;
    const uDirection = board.grainRotated && u === width ? -1 : 1;
    uv.setXY(i, uDirection * (position.getComponent(i, u) + mesh.position.getComponent(u)),
      position.getComponent(i, v) + mesh.position.getComponent(v));
  }
  return geometry;
}

function texturedGeometry(mesh, surface) {
  if (!surface?.map) return mesh.geometry;
  const board = mesh.userData.board;
  if (board) return geometryFor(mesh.geometry, `uv:${mesh.id}:${Boolean(board.grainRotated)}`,
    () => mappedBoardGeometry(mesh, board));
  return geometryFor(mesh.geometry, 'uv', () => mappedGeometry(mesh.geometry, mesh.userData.sceneNode?.wallAlong));
}

function finish(mesh, textured, surface, opaque, wallsXray, photo = false) {
  const wall = Boolean(mesh.userData.sceneNode?.wallId);
  const xray = wall && wallsXray;
  const source = mesh.material;
  const optics = photo ? surface : null;
  const physical = source.isMeshStandardMaterial && (optics?.specularIntensity !== undefined
    || optics?.ior !== undefined || optics?.transmission !== undefined);
  const key = [mesh.id, textured, opaque, xray, photo, physical].join(':');
  const material = materialFor(source, key, () => {
    if (!physical || source.isMeshPhysicalMaterial) return source.clone();
    const upgraded = new THREE.MeshPhysicalMaterial();
    const defines = upgraded.defines;
    THREE.MeshStandardMaterial.prototype.copy.call(upgraded, source);
    upgraded.defines = defines;
    return upgraded;
  });
  const map = surface?.map ?? null;
  if (material.map !== map) {
    material.map = map;
    material.needsUpdate = true;
  }
  const vertexColors = !surface && source.vertexColors;
  if (material.vertexColors !== vertexColors) {
    material.vertexColors = vertexColors;
    material.needsUpdate = true;
  }
  material.color.copy(surface?.color ?? source.color);
  if (material.isMeshStandardMaterial) {
    material.roughness = surface?.roughness ?? source.roughness;
    material.metalness = optics?.metalness ?? source.metalness;
  }
  if (material.isMeshPhysicalMaterial) {
    material.specularIntensity = optics?.specularIntensity ?? source.specularIntensity ?? 1;
    material.transmission = optics?.transmission ?? source.transmission ?? 0;
    material.ior = optics?.ior ?? source.ior ?? 1.5;
  }
  material.opacity = surface?.opacity ?? (wall || (opaque && !mesh.userData.glazing && !mesh.userData.customFrontGlass) ? 1 : source.opacity);
  // Transmission carries light through the entire surface, without alpha gaps.
  if (optics?.transmission > 0) material.opacity = 1;
  if (xray) material.opacity = Math.min(material.opacity, source.opacity);
  material.transparent = material.opacity < 1;
  material.depthWrite = !material.transparent;
  return material;
}

// The normal 3D scene also contains the grid and outlines. Temporarily swap
// only assigned meshes so shared cabinet materials never leak between boards.
export function drawColors(renderer, scene, camera, lookup = viewFinish, wallsXray = true) {
  const originals = [];
  try {
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const id = inheritedMaterial(mesh);
      const wall = Boolean(mesh.userData.sceneNode?.wallId);
      const surface = id && lookup(null, id, wall);
      if (!surface && !wall) return;
      originals.push([mesh, mesh.material, mesh.geometry]);
      mesh.geometry = texturedGeometry(mesh, surface);
      mesh.material = finish(mesh, wall, surface, false, wallsXray);
    });
    renderer.render(scene, camera);
  } finally {
    for (const [mesh, material, geometry] of originals) {
      mesh.material = material;
      mesh.geometry = geometry;
    }
  }
}

export function shownWall(view, wall) {
  if (view.type === 'plan') return view.direction === 'top' || view.direction === wall.id;
  if (view.detail !== 'photo') return true;
  // Cut away walls between the outside camera and the interior.
  const eye = view.camera.isPerspectiveCamera ? view.camera.position.clone().sub(wall.mesh.position)
    : view.camera.getWorldDirection(new THREE.Vector3()).negate();
  return wall.inward.dot(eye) > 0;
}

export function displayScene(source, view, room, lookup = viewFinish) {
  const scene = new THREE.Scene();
  scene.background = source.background;
  const lines = new THREE.Scene();
  const plan = view.type === 'plan';
  const wire = ['wire', 'dashed'].includes(view.detail);
  const photo = view.detail === 'photo';
  const textured = photo || view.detail === 'texture';
  const objects = [];
  const lights = [];
  scene.userData.ambient = source.userData.ambient ?? 1;
  const excluded = new Set();
  for (const wall of room?.walls ?? []) {
    if (!shownWall(view, wall)) wall.mesh.traverse(node => excluded.add(node));
  }
  source.updateMatrixWorld(true);
  source.traverseVisible(object => {
    if (object.isLight) {
      if (!wire && !(photo && object.isHemisphereLight)) {
        const ambient = photo && object.userData.defaultSceneLight ? scene.userData.ambient : 1;
        if (ambient === 0) return;
        const light = object.clone();
        light.intensity *= ambient;
        const item = { object, light };
        syncLight(item);
        scene.add(light);
        if (light.target) scene.add(light.target);
        lights.push(item);
      }
      return;
    }
    if (!object.isMesh || !object.geometry.getAttribute('position')?.count) return;
    if (photo && object.userData.lightMarker) return;
    if (excluded.has(object)) return;
    const wall = object.userData.sceneNode?.wallId;
    const slot = textured ? surfaceSlot(object) : null;
    const id = !wire && inheritedMaterial(object);
    const showTexture = textured || Boolean(wall && id);
    const surface = id || slot ? lookup(slot, id, showTexture) : null;
    const geometry = texturedGeometry(object, surface);
    const material = wire ? depth : finish(object, showTexture, surface, plan || photo, view.wallsXray ?? true, photo);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(object.matrixWorld);
    scene.add(mesh);
    let edges;
    // Textured 3D views otherwise omit the source outlines entirely. Keep the
    // front seams visible even when the real gap is zero, but not in photos.
    if (plan || (view.detail === 'texture' && slot === 'front')) {
      const geometry = geometryFor(object.geometry, 'edges', () => {
        const result = new THREE.EdgesGeometry(object.geometry, object.userData.board?.runnerMachining?.length ? 20 : 1);
        new THREE.LineSegments(result, solid).computeLineDistances();
        return result;
      });
      edges = new THREE.LineSegments(geometry, plan ? solid : frontOutline);
      edges.matrixAutoUpdate = false;
      edges.matrix.copy(mesh.matrix);
      lines.add(edges);
    }
    objects.push({ object, mesh, edges });
  });
  return { scene, lines, objects, lights };
}

function syncLight({ object, light }) {
  object.updateWorldMatrix(true, false);
  object.matrixWorld.decompose(light.position, light.quaternion, light.scale);
  if (light.target) object.target.getWorldPosition(light.target.position);
}

export function syncPositions(display) {
  for (const { object, mesh, edges } of display.objects) {
    object.updateWorldMatrix(true, false);
    mesh.matrix.copy(object.matrixWorld);
    mesh.matrixWorldNeedsUpdate = true;
    if (edges) {
      edges.matrix.copy(mesh.matrix);
      edges.matrixWorldNeedsUpdate = true;
    }
  }
  for (const light of display.lights) syncLight(light);
}

export function drawProjection(renderer, display, view) {
  const { camera, detail } = view;
  renderer.render(display.scene, camera);
  if (!display.lines.children.length) return;
  renderer.autoClear = false;
  try {
    // Reuse the filled surfaces' depth buffer. GreaterDepth draws ONLY the
    // occluded portions; the visible pass remains continuous at intersections.
    if (detail === 'dashed') {
      masked.scale = view.canvas.clientHeight * camera.zoom / (camera.top - camera.bottom);
      display.lines.overrideMaterial = masked;
      renderer.render(display.lines, camera);
    }
    display.lines.overrideMaterial = view.type !== 'plan' && detail === 'texture' ? frontOutline : solid;
    renderer.render(display.lines, camera);
  } finally {
    renderer.autoClear = true;
  }
}
