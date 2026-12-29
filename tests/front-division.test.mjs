import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { bandingFor } from '../src/edge-banding-data.mjs';
import { cabinetBodyBoards, cabinetFrontBoards } from '../src/cabinet-body.mjs';
import { cabinetIssue, cabinetLegLayout, defaultCabinet, frontDivision, frontLayout, interiorBounds, validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

function dividedCabinet() {
  const cabinet = defaultCabinet();
  const margins = { top: 0, bottom: 0, left: 0, right: 0 };
  cabinet.front = {
    thickness: 1.8, bodyGap: 0, toFloor: false,
    division: {
      type: 'frontDivision', id: 'root', direction: 'horizontal', sizes: ['*', '*'], gap: 2,
      margins: { top: -3, bottom: -1, left: -4, right: -2 },
      cells: [
        { type: 'front', id: '0' },
        {
          type: 'frontDivision', id: 'right', direction: 'vertical', sizes: [30, '*'], gap: 1, margins,
          cells: [{ type: 'front', id: 'upper' }, null]
        }
      ]
    }
  };
  return cabinet;
}

test('nested front divisions split both ways and place fronts beyond the cabinet outline', () => {
  const data = dividedCabinet();
  assert.equal(cabinetIssue(data), null);
  const [left, right] = frontLayout(data).cells;
  assert.deepEqual(left, {type: 'front', id: '0', width: 32, height: 86, x: -18, y: 42});
  assert.deepEqual(right.cells, [
    {type: 'front', id: 'upper', width: 32, height: 30, x: 16, y: 70}, null
  ]);
  const cabinet = createCabinet(data);
  const identify = node => node.userData.sceneNode.key;
  assert.equal(cabinet.frontGroup.name, 'Podział Frontu');
  assert.deepEqual(cabinet.frontGroup.children.map(identify), ['fronts/0', 'fronts/division/right']);
  const nested = cabinet.frontGroup.children[1];
  assert.deepEqual(nested.children.map(identify), ['fronts/upper']);
  assert.deepEqual(bandingFor(data, 'fronts/upper'), {left:true, right:true, front:true, rear:true});
  disposeCabinet(cabinet);
});

test('legacy front geometry and scene keys survive conversion to the division model', () => {
  const cabinet = defaultCabinet();
  cabinet.front.sizes = [20, '*'];
  cabinet.front.innerGap = 2;
  cabinet.front.margins = { top: 0, bottom: 0, left: 1, right: 2 };
  const expected = [
    {type: 'front', id: '0', width: 20, height: 82, x: -19, y: 41},
    {type: 'front', id: '1', width: 35, height: 82, x: 10.5, y: 41}
  ];
  assert.deepEqual(frontLayout(cabinet).cells, expected);
  const division = frontDivision(cabinet.front);
  const { thickness, bodyGap, toFloor } = cabinet.front;
  cabinet.front = { thickness, bodyGap, toFloor, division };
  assert.deepEqual(frontLayout(cabinet).cells, expected);
});

test('CUBI 22 round-trips empty fields, nested divisions and stable material keys', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-fronts-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'fronts.cubi');
  const data = dividedCabinet();
  const materials = { 'fronts/0': 'solid-white', 'fronts/division/right': 'solid-red' };
  const objects = [{ ...data, materials }, defaultCabinet()];
  await files.writeProject(file, objects);
  assert.equal(JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json'])).version, 30);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({format: 'cubicraft', version: 21, objects}), /CUBI 22/);
  const root = data.front.division;
  root.cells[1].cells[0].id = '0';
  assert.equal(cabinetIssue(data).section, 'front');
  root.cells[1].cells[0].id = 'upper';
  root.margins.right = 100;
  assert.equal(cabinetIssue(data).section, 'front');
});

test('new cabinets use a 2 mm front gap while explicit zero gaps remain unchanged', () => {
  const data = defaultCabinet();
  assert.equal(data.front.innerGap, 0.2);
  assert.equal(frontLayout(data).cells[0].width, 60);
  data.front.sizes = ['*', '*'];
  const gap = () => {
    const [left, right] = frontLayout(data).cells;
    return right.x - right.width / 2 - (left.x + left.width / 2);
  };
  assert.ok(Math.abs(gap() - 0.2) < 1e-10);
  data.front.innerGap = 0;
  assert.ok(Math.abs(gap()) < 1e-10);
  assert.equal(frontDivision(data.front).gap, 0);
});

test('inset fronts fit between the sides and can cover either crown independently', t => {
  const data = defaultCabinet();
  data.legHeight = 10;
  data.front.inset = { overlayTop: false, overlayBottom: false };
  data.front.bodyGap = 0.2;
  data.top = {
    type: 'rail',
    front: { width: 7, orientation: 'vertical' },
    rear: { width: 10, orientation: 'horizontal' }
  };
  data.bodyBoards = { 'body/left': { thickness: 2 }, 'body/bottom': { thickness: 2.5 } };
  data.frontBoards = { 'fronts/0': { thickness: 2.2 } };
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);

  for (const overlayTop of [false, true]) {
    for (const overlayBottom of [false, true]) {
      data.front.inset = { overlayTop, overlayBottom };
      assert.equal(cabinetIssue(data), null);
      const { x, y, width, height } = frontLayout(data).cells[0];
      near(x - width / 2, -28);
      near(x + width / 2, 28.2);
      near(y + height / 2, overlayTop ? 82 : 75);
      near(y - height / 2, overlayBottom ? 10 : 12.5);

      const body = cabinetBodyBoards(data);
      const frontEdge = key => Math.max(...body.find(part => part.key === key).profiles.map(profile => profile.end));
      near(frontEdge('body/left'), 30);
      near(frontEdge('body/right'), 30);
      near(frontEdge('body/top/0'), overlayTop ? 27.6 : 30);
      near(frontEdge('body/bottom'), overlayBottom ? 27.6 : 30);
      const [{ profiles: [front] }] = cabinetFrontBoards(data);
      near(front.start, 27.8);
      near(front.end, 30);
      near(interiorBounds(data).front, 27.6);
      const legs = cabinetLegLayout(data);
      near(legs.frontZ + legs.radius + legs.insets.front, frontEdge('body/bottom'));
    }
  }
  const scene = createCabinet(data);
  t.after(() => disposeCabinet(scene));
  const [mesh] = scene.frontGroup.children;
  near(mesh.position.z + mesh.geometry.parameters.depth / 2, 30);
  near(mesh.geometry.parameters.width, 56.2);
  near(mesh.geometry.parameters.height, 72);
});

test('CUBI 35 saves inset fronts and preserves overlay fronts alongside them', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-inset-fronts-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'fronts.cubi');
  const data = defaultCabinet();
  data.front.inset = { overlayTop: true, overlayBottom: false };
  const objects = [defaultCabinet(), data];
  await files.writeProject(file, objects);
  const project = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(project.version, 35);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({ ...project, version: 34 }), /CUBI 35/);

  data.legHeight = 10;
  data.front.toFloor = true;
  assert.equal(cabinetIssue(data).section, 'legs');
  data.front.inset.overlayBottom = true;
  assert.equal(cabinetIssue(data), null);
  const { thickness, bodyGap, toFloor, inset } = data.front;
  data.front = { thickness, bodyGap, toFloor, inset, division: frontDivision(data.front) };
  data.front.division.margins.left = -0.2;
  assert.equal(cabinetIssue(data).section, 'front');
});
