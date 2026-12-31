import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { cabinetBodyBoards, cabinetBoardStock, cabinetFrontBoards } from '../src/cabinet-body.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import { cabinetIssue, cabinetMeasures, defaultCabinet, frontDivision, interiorBounds } from '../src/project-data.mjs';
import files from '../src/project-file.js';
import { defaultBasicShape } from '../src/scene-object-data.mjs';
import { captureBooleanTool, runnerBoardGeometry } from '../src/solid-machining.mjs';

test('rectangular machined drawer sides stay centred and retain a blind pilot hole', t => {
  const dimensions = { length: 50, width: 15, thickness: 1.8 };
  const machining = [{ type: 'circle', face: 'A', depth: 0.5, center: [10, 4], diameter: 0.3 }];
  const geometry = runnerBoardGeometry(dimensions, machining);
  const material = new THREE.MeshBasicMaterial();
  t.after(() => { geometry.dispose(); material.dispose(); });
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box.getCenter(new THREE.Vector3()).length() < 1e-5);
  assert.ok(box.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(1.8, 15, 50)) < 1e-5);
  const mesh = new THREE.Mesh(geometry, material);
  const hit = (y, z) => new THREE.Raycaster(new THREE.Vector3(5, y, z), new THREE.Vector3(-1, 0, 0))
    .intersectObject(mesh, false)[0]?.point.x;
  assert.ok(Math.abs(hit(-3.5, -15) - 0.4) < 1e-5);
  assert.ok(Math.abs(hit(0, 0) - 0.9) < 1e-5);
});

test('a side with several profile slices retains its thickness and both cuts after reopening', async t => {
  const cabinet = defaultCabinet();
  cabinet.joints.topLeft = 'miter';
  cabinet.top = { type: 'rail', front: { width: 10, orientation: 'vertical' }, rear: { width: 10, orientation: 'horizontal' } };
  const key = 'body/left';
  const settings = { thickness: 2.5 };
  cabinet.bodyBoards = { [key]: settings };

  const panel = cabinetBodyBoards(cabinet).find(board => board.key === key);
  assert.equal(panel.profiles.length, 3);
  const { dimensions: { length, width }, frame } = cabinetBoardStock(panel);
  const pose = {
    position: new THREE.Vector3().setFromMatrixPosition(frame),
    rotation: new THREE.Quaternion().setFromRotationMatrix(frame)
  };
  settings.machining = [{
    type: 'groove', face: 'A', depth: 0.8, start: [length / 4, width / 2], end: [length * 3 / 4, width / 2],
    width: 0.6, count: 1, spacing: 0
  }];
  const cutter = {
    ...defaultBasicShape(), dimensions: { length: 5, width: 3, height: 3 }, position: { x: -29, y: 33, z: 5 }
  };
  settings.booleanMachining = [captureBooleanTool(pose, cutter, 'subtract', 'Narzędzie')];

  const directory = await mkdtemp(join(tmpdir(), 'cubicraft-body-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'project.cubi');
  await files.writeProject(file, [cabinet], 'mm');
  const [loaded] = await files.readProject(file);
  assert.equal(loaded.bodyBoards[key].thickness, 2.5);
  assert.equal(loaded.bodyBoards[key].machining[0].depth, 0.8);
  assert.equal(loaded.bodyBoards[key].booleanMachining[0].mode, 'subtract');
  assert.equal(cabinetIssue(loaded), null);
  assert.equal(interiorBounds(loaded).left, -27.5);

  const item = createCabinet(loaded);
  t.after(() => disposeCabinet(item));
  item.group.updateMatrixWorld(true);
  const side = item.group.getObjectByName('Lewy bok');
  const hit = (y, z) => new THREE.Raycaster(new THREE.Vector3(0, y, z), new THREE.Vector3(-1, 0, 0))
    .intersectObjects(side.children).find(({ object }) => object.isMesh)?.point.x;
  assert.equal(hit(34, 5), undefined);
  assert.ok(Math.abs(hit(41, 5) - (-28.3)) < 1e-5);
  assert.equal(hit(50, 5), -27.5);
  assert.equal(collectCutList([item]).find(row => row[1] === 'Lewy bok')[2], 25);
});

test('a nested front retains its own stock and machining in a saved cabinet', async t => {
  const cabinet = defaultCabinet();
  cabinet.front.sizes = ['*', '*'];
  const division = frontDivision(cabinet.front);
  division.cells[1] = {
    ...division, id: 'nested', direction: 'vertical', cells: [{ type: 'front', id: 'edited' }, null]
  };
  const { thickness, bodyGap, toFloor } = cabinet.front;
  cabinet.front = { thickness, bodyGap, toFloor, division };
  const key = 'fronts/edited';
  const machining = [{
    type: 'circle', face: 'A', depth: null, center: [4, 5], diameter: 2
  }];
  cabinet.frontBoards = { [key]: { thickness: 2.5, machining } };

  const directory = await mkdtemp(join(tmpdir(), 'cubicraft-front-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'project.cubi');
  await files.writeProject(file, [cabinet], 'm');
  const [loaded] = await files.readProject(file);
  assert.deepEqual(loaded.frontBoards, cabinet.frontBoards);

  const innerZ = cabinetMeasures(loaded).frontInnerZ;
  const [inherited, edited] = cabinetFrontBoards(loaded);
  assert.equal(edited.key, key);
  assert.equal(edited.profiles[0].start, innerZ);
  assert.equal(edited.profiles[0].end, innerZ + 2.5);
  assert.equal(inherited.profiles[0].end, innerZ + loaded.front.thickness);

  const item = createCabinet(loaded);
  t.after(() => disposeCabinet(item));
  item.group.updateMatrixWorld(true);
  const mesh = item.group.getObjectByName('Front 2');
  const { frame, dimensions } = cabinetBoardStock(edited);
  const ray = new THREE.Raycaster(
    new THREE.Vector3(4 - dimensions.length / 2, 20, 5 - dimensions.width / 2).applyMatrix4(frame),
    new THREE.Vector3(0, 0, -1)
  );
  assert.equal(ray.intersectObject(mesh, false).length, 0);
  assert.deepEqual(collectCutList([item]).filter(row => row[1].startsWith('Front ')).map(row => row[2]), [18, 25]);
});
