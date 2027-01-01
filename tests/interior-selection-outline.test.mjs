import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { interiorOutlinePositions, createInteriorSelectionOutlines } from '../src/interior-selection-outline.js';

function box(parent, size, center, outline = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
  mesh.position.set(...center);
  if (outline) mesh.userData.interiorOutline = true;
  parent.add(mesh);
  return mesh;
}

function fixture() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  box(root, [60, 80, 2], [0, 40, 30]); // Cabinet front, never outlined.
  const interior = new THREE.Group();
  root.add(interior);
  const shelf = box(interior, [56, 2, 55], [0, 25, 0], true);
  const drawer = new THREE.Group();
  drawer.userData.interiorOutline = true;
  drawer.position.y = 5;
  interior.add(drawer);
  box(drawer, [50, 2, 50], [0, 0, 0]);
  box(drawer, [50, 12, 2], [0, 5, 24]);
  return { scene, root, interior, shelf, drawer };
}

const edgesPerBox = 12 * 2 * 3;

test('outlines shelves and whole drawer assemblies, not the cabinet front or fittings separately', () => {
  const { root, shelf, drawer } = fixture();
  const positions = interiorOutlinePositions(root);
  assert.equal(positions.length, 2 * edgesPerBox);
  assert.deepEqual(positions.slice(0, 6), [-28, 24, -27.5, 28, 24, -27.5]);
  shelf.visible = false;
  assert.equal(interiorOutlinePositions(root).length, edgesPerBox);
  drawer.visible = false;
  assert.deepEqual(interiorOutlinePositions(root), []);
});

test('nested and rotated cabinet outlines use cabinet-local coordinates', () => {
  const { scene, root } = fixture();
  const original = interiorOutlinePositions(root);
  const parent = new THREE.Group();
  scene.add(parent);
  parent.add(root);
  parent.position.set(13, 30, -40);
  parent.rotation.y = Math.PI / 3;
  root.position.set(5, 7, 9);
  root.rotation.y = Math.PI / 4;
  const moved = interiorOutlinePositions(root);
  assert.equal(moved.length, original.length);
  moved.forEach((value, i) => assert.ok(Math.abs(value - original[i]) < 1e-8));
  parent.visible = false;
  assert.deepEqual(interiorOutlinePositions(root), []);
});

test('selection overlay is isolated, follows transforms and disposes geometry on deselection', () => {
  const { root, interior } = fixture();
  const annotations = new THREE.Scene();
  const overlay = createInteriorSelectionOutlines(annotations);
  overlay.setCabinets([root, root]);
  assert.equal(annotations.children.length, 1);
  const line = annotations.children[0];
  assert.equal(line.isLineSegments, true);
  assert.equal(line.material.isLineDashedMaterial, true);
  assert.equal(line.material.depthTest, false);
  assert.equal(line.material.depthWrite, false);
  assert.equal(line.material.linewidth, 1);
  assert.ok(line.geometry.getAttribute('lineDistance'));
  assert.equal(root.children.length, 2);
  root.position.x += 20;
  assert.equal(overlay.sync(), true);
  assert.ok(line.matrix.equals(root.matrixWorld));
  assert.equal(overlay.sync(), false);
  let disposed = false;
  line.geometry.addEventListener('dispose', () => { disposed = true; });
  interior.visible = false;
  overlay.setCabinets([root]);
  assert.equal(disposed, true);
  assert.equal(annotations.children.length, 0);
  interior.visible = true;
  overlay.setCabinets([root]);
  overlay.setCabinets([]);
  assert.equal(annotations.children.length, 0);
});
