import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ballBearingCutSizes, ballBearingParts, ballBearingSpec } from '../src/ball-bearing-drawer.mjs';
import { cabinetIssue, defaultCabinet, validateProject, zeroInteriorMargins } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import files from '../src/project-file.js';

const bounds = { left: 0, right: 50, bottom: 10, top: 30, rear: -45, front: 5 };
const drawer = { type: 'ballBearing', mechanism: 'standard', slideThickness: 12.7,
  thickness: 18, height: 120, nominalLength: 500 };

test('catalogue lengths and the push stroke both constrain the nominal slide length', () => {
  const expected = { standard: [250, 300, 350, 400, 450, 500], soft: [250, 300, 350, 400, 450, 500],
    push: [300, 350, 400, 450], pushSoft: [300, 350, 400, 450] };
  for (const [mechanism, lengths] of Object.entries(expected)) {
    assert.deepEqual(ballBearingSpec(bounds, { ...drawer, mechanism }).lengths, lengths);
  }
  const push = { ...drawer, mechanism: 'pushSoft' };
  assert.equal(ballBearingCutSizes(bounds, push), null);
  assert.equal(ballBearingCutSizes({ ...bounds, rear: -45.34 }, push), null);
  assert.equal(ballBearingCutSizes({ ...bounds, rear: -45.35 }, push).length, 500);
  assert.equal(ballBearingSpec({ ...bounds, rear: -75 }, drawer).lengths.at(-1), 750);
  assert.equal(ballBearingSpec({ ...bounds, right: 5 }, drawer), null);
  assert.equal(ballBearingCutSizes(bounds, { ...drawer, height: 40 }), null);
});

test('the box loses two slide thicknesses and has a bottom flush with the sides', () => {
  const round = value => Number(value.toFixed(8)) + 0;
  const edge = (part, axis, sign) => round(part.center[axis] + sign * part.size[axis] / 2);
  for (const slideThickness of [12.7, 16]) {
    const item = { ...drawer, slideThickness };
    const cut = ballBearingCutSizes(bounds, item);
    assert.equal(cut.outerWidth, 500 - 2 * slideThickness);
    const parts = ballBearingParts(bounds, item);
    const find = key => parts.find(part => part.key === key);
    const bottom = find('bottom');
    assert.equal(edge(bottom, 1, -1), bounds.bottom);
    assert.equal(edge(find('front'), 1, -1), edge(bottom, 1, 1));
    assert.equal(edge(find('back'), 1, -1), edge(bottom, 1, 1));
    for (const [side, outside, sign] of [['left', bounds.left, -1], ['right', bounds.right, 1]]) {
      const board = find('side/' + side), slide = find('runner/' + side);
      assert.equal(edge(board, 1, -1), bounds.bottom);
      assert.equal(edge(board, 0, sign), edge(slide, 0, -sign));
      assert.equal(edge(slide, 0, sign), outside);
      assert.equal(slide.size[0], slideThickness / 10);
      assert.equal(edge(slide, 2, -1), bounds.rear);
    }
  }
});

test('nested GTV drawers validate, round-trip in CUBI 49, and contribute only their five boards to the cut list', async t => {
  const cabinet = defaultCabinet();
  const item = { ...drawer, mechanism: 'pushSoft', nominalLength: 450 };
  cabinet.interior.items = [{ type: 'division', axis: 'vertical', mode: 'equal', count: 2,
    margins: zeroInteriorMargins(), cells: [[item], []] }];
  assert.equal(cabinetIssue(cabinet), null);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 48, unit: 'mm',
    objects: encodeProjectLengths([cabinet], 'mm') }), /CUBI 49/);
  const folder = await mkdtemp(join(tmpdir(), 'cubi-ball-drawer-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, 'drawer.cubi');
  for (const unit of ['mm', 'cm', 'm']) {
    await files.writeProject(path, [cabinet], unit);
    assert.deepEqual(await files.readProject(path), [cabinet]);
  }

  const model = createCabinet(cabinet);
  t.after(() => disposeCabinet(model));
  const group = model.group.getObjectByName('Szuflada kulkowa GTV');
  assert.equal(group.children.length, 7);
  assert.equal(group.children.filter(child => child.userData.board).length, 5);
  const names = new Set(group.children.map(child => child.name));
  const rows = collectCutList([model]).filter(row => names.has(row[1]));
  assert.equal(rows.length, 5);
  assert.equal(rows.find(row => row[1] === 'Dno')[2], 18);

  item.nominalLength = 600;
  assert.match(cabinetIssue(cabinet).message, /prowadnicach kulkowych/);
});

test('switching off the front wall replaces only that blank with the cam fittings', t => {
  const normal = ballBearingParts(bounds, drawer);
  const open = ballBearingParts(bounds, { ...drawer, frontWall: false });
  assert.deepEqual(open.filter(part => part.shape !== 'cam'), normal.filter(part => part.key !== 'front'));
  assert.deepEqual(open.filter(part => part.shape === 'cam').map(part => part.key),
    ['cam/left/0', 'cam/left/1', 'cam/right/0', 'cam/right/1']);
  assert.equal(ballBearingParts(bounds, { ...drawer, frontWall: 'false' }), null);

  const cabinet = defaultCabinet();
  cabinet.interior.items = [{ ...drawer, frontWall: false }];
  const model = createCabinet(cabinet);
  t.after(() => disposeCabinet(model));
  const drawerGroup = model.group.getObjectByName('Szuflada kulkowa GTV');
  const cams = drawerGroup.children.filter(mesh => mesh.geometry.type === 'CylinderGeometry');
  assert.equal(cams.length, 4);
  assert.ok(cams.every(mesh => !mesh.userData.board));
  const rows = collectCutList([model]);
  assert.equal(rows.filter(row => row[1] === 'Ścianka przednia skrzynki').length, 0);
  assert.equal(rows.filter(row => row[1] === 'Ścianka tylna').length, 1);
  assert.equal(rows.filter(row => row[1].startsWith('Front ')).length, 1);
  assert.equal(rows.filter(row => row[1].includes('Mimośród')).length, 0);
});

test('CUBI 50 persists the front-wall option in nested drawers', async t => {
  const cabinet = defaultCabinet();
  cabinet.interior.items = [{ type: 'division', axis: 'vertical', mode: 'equal', count: 2,
    margins: zeroInteriorMargins(), cells: [[{ ...drawer, frontWall: false }], []] }];
  assert.equal(cabinetIssue(cabinet), null);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 49, unit: 'mm',
    objects: encodeProjectLengths([cabinet], 'mm') }), /CUBI 50/);
  const folder = await mkdtemp(join(tmpdir(), 'cubi-drawer-front-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, 'drawer.cubi');
  await files.writeProject(path, [cabinet], 'mm');
  assert.deepEqual(await files.readProject(path), [cabinet]);
});
