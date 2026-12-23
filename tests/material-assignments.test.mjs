import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import * as THREE from 'three';
import { acceptsMaterial, assignMaterial, inheritedMaterial, assignments, restoreMaterials } from '../src/material-assignments.js';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { defaultCabinet, validateProject } from '../src/project-data.mjs';
import { defaultCountertop } from '../src/scene-object-data.mjs';
import { displayScene, drawColors } from '../src/view-materials.js';
import { createRoom, disposeRoom } from '../src/room.js';
import files from '../src/project-file.js';

function node(root, key) {
  let result;
  root.traverse(child => { if (child.userData.sceneNode?.key === key) result = child; });
  return result;
}

test('group assignments cover hidden parts, respect branch boundaries and allow resetting one board', t => {
  const cabinet = createCabinet(defaultCabinet());
  t.after(() => disposeCabinet(cabinet));
  const root = cabinet.group;
  const left = node(root, 'body/left');
  const body = node(root, 'body');
  assignMaterial(root, 'solid-white');
  assignMaterial(body, 'solid-red');
  assignMaterial(left, 'solid-navy');
  assert.equal(inheritedMaterial(left.children[0]), 'solid-navy');
  assert.equal(inheritedMaterial(node(root, 'body/right')), 'solid-red');
  assert.equal(inheritedMaterial(node(root, 'fronts/0')), 'solid-white');
  assignMaterial(left, null);
  assert.equal(inheritedMaterial(left.children[0]), 'solid-red');
  left.visible = false;
  assignMaterial(left, 'solid-navy');
  assignMaterial(body, 'boards-h1180');
  assert.deepEqual(assignments(root).materials, { root: 'solid-white', body: 'boards-h1180' });
  assert.equal(inheritedMaterial(left), 'boards-h1180');
  const edited = createCabinet(defaultCabinet());
  t.after(() => disposeCabinet(edited));
  restoreMaterials(edited.group, assignments(root).materials);
  assert.equal(inheritedMaterial(node(edited.group, 'body/left')), 'boards-h1180');
});

test('boards sharing the same Three.js material can have different colors and textures', t => {
  const cabinet = createCabinet(defaultCabinet());
  t.after(() => disposeCabinet(cabinet));
  const scene = new THREE.Scene();
  scene.add(cabinet.group);
  const left = node(scene, 'body/left').children[0];
  const right = node(scene, 'body/right').children[0];
  const original = left.material;
  assert.equal(original, right.material);
  assignMaterial(node(scene, 'body'), 'solid-red');
  assignMaterial(node(scene, 'body/left'), 'solid-navy');
  const map = new THREE.Texture();
  const lookup = (slot, id, textured) => id && ({ opacity: 1,
    color: new THREE.Color(id === 'solid-red' ? 'red' : 'navy'),
    map: textured && id === 'solid-red' ? map : null });
  const result = displayScene(scene, {type:'orbit', detail:'texture'}, null, lookup);
  const material = object => result.objects.find(item => item.object === object).mesh.material;
  assert.equal(material(right).map, map);
  assert.equal(material(left).map, null);
  drawColors({ render() {
    assert.equal(right.material.color.getHex(), 0xff0000);
    assert.equal(left.material.color.getHex(), 0x000080);
    assert.equal(right.material.map, null);
  } }, scene, null, lookup);
  assert.equal(material(right).map, map);
  assert.equal(left.material, original);
  assert.equal(right.material, original);
  map.dispose();
});

test('CUBI retains material references for individual objects and keeps unassigned files at v14', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-materials-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'test.cubi');
  const version = async () => JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json'])).version;
  await files.writeProject(file, [defaultCabinet()]);
  assert.equal(await version(), 14);
  const objects = [
    { ...defaultCabinet(), materials: { body: 'boards-h1180', 'body/left': 'solid-red' } },
    defaultCabinet(),
    { ...defaultCountertop(), materials: { board: 'user-local-id' } },
    { type:'room', dimensions:{length:500,width:300,height:250,wallThickness:10,floorThickness:8},
      hiddenWalls:[], hiddenParts:[], materials:{'walls/north':'solid-green'} }
  ];
  await files.writeProject(file, objects);
  assert.equal(await version(), 15);
  assert.deepEqual((await files.readProject(file)).map(o => o.materials), objects.map(o => o.materials));
});

test('invalid assignments are rejected without relaxing validation of geometry', () => {
  const check = object => validateProject({ format: 'cubicraft', version:15, objects:[object] });
  for (const materials of [null, [], {'../bad':'a'}, {body:'../x'}, {root:123}]) {
    assert.throws(() => check({...defaultCabinet(), materials}), /materiałów/);
  }
  assert.throws(() => check({...defaultCabinet(), extra: true, materials:{body:'solid-red'}}));
});

test('wall finishes use physical UVs and X-ray changes opacity without dropping the texture', t => {
  const room = createRoom({ height: 250, wallThickness: 10, floorThickness: 8 }, [],
    [[0, 0], [300, 400], [0, 400]]);
  t.after(() => disposeRoom(room));
  const scene = new THREE.Scene();
  scene.add(room.group);
  const wall = room.walls[0];
  const initialGeometry = wall.mesh.geometry;
  const initialMaterial = wall.mesh.material;
  assert.ok(acceptsMaterial(wall.mesh, { category: 'walls' }));
  assert.ok(acceptsMaterial(wall.mesh, { category: 'solid' }));
  assert.equal(acceptsMaterial(wall.mesh, { category: 'boards' }), false);
  assert.equal(acceptsMaterial(room.group, { category: 'walls' }), false);
  assignMaterial(wall.mesh, 'walls-brick');
  const map = new THREE.Texture();
  t.after(() => map.dispose());
  const lookup = (slot, id, textured) => id && {
    color: new THREE.Color('white'), opacity: 1, map: textured ? map : null
  };
  const rendered = enabled => displayScene(scene,
    { type: 'plan', direction: wall.id, detail: 'color', wallsXray: enabled }, room, lookup)
    .objects.find(item => item.object === wall.mesh).mesh;
  const transparent = rendered(true), opaque = rendered(false);
  assert.equal(transparent.material.map, map);
  assert.equal(transparent.material.opacity, 0.5);
  assert.equal(transparent.material.depthWrite, false);
  assert.equal(opaque.material.map, map);
  assert.equal(opaque.material.opacity, 1);
  assert.equal(opaque.material.depthWrite, true);

  const { position, normal, uv } = opaque.geometry.attributes;
  const [x, z] = wall.mesh.userData.sceneNode.wallAlong;
  const coordinates = [];
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(normal.getY(i)) < 0.1 && Math.abs(x * normal.getX(i) + z * normal.getZ(i)) < 0.1) {
      coordinates.push(uv.getX(i));
    }
  }
  assert.ok(Math.abs(Math.max(...coordinates) - Math.min(...coordinates) - 500) < 1e-4);
  drawColors({ render() {
    assert.equal(wall.mesh.material.map, map);
    assert.equal(wall.mesh.material.opacity, 1);
    assert.equal(wall.mesh.geometry, opaque.geometry);
  } }, scene, null, lookup, false);
  assert.equal(wall.mesh.geometry, initialGeometry);
  assert.equal(wall.mesh.material, initialMaterial);
});
