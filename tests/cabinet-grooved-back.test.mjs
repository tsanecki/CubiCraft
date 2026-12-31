import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { Raycaster, Vector3 } from 'three';
import { cabinetBodyBoards } from '../src/cabinet-body.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import { cabinetIssue, defaultCabinet, interiorBounds, validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, actual + ' != ' + expected);

for (const grooveDepth of [1, 0]) {
  test(`back at ${grooveDepth * 10} mm fits into both sides and both crowns`, t => {
    const data = defaultCabinet();
    data.back = { type: 'grooved', thickness: 0.3, grooveDepth };
    data.legHeight = 10;
    data.joints.topLeft = 'miter';
    data.joints.bottomRight = 'panel';
    assert.equal(cabinetIssue(data), null);

    const scene = createCabinet(data);
    t.after(() => disposeCabinet(scene));
    scene.group.updateMatrixWorld(true);
    const back = scene.group.getObjectByName('Plecy');
    const start = -30 + grooveDepth;
    const middle = start + 0.15;
    near(back.position.z - back.geometry.parameters.depth / 2, start);
    near(back.geometry.parameters.width, 57.4);
    near(back.geometry.parameters.height, 69.4);
    near(interiorBounds(data).rear, start + 0.3);

    function hit(part, z, direction) {
      const target = scene.group.getObjectByName(part);
      const ray = new Raycaster(new Vector3(0, 40, z), new Vector3(...direction));
      return ray.intersectObject(target, true).find(({ object }) => object.isMesh).point;
    }

    near(hit('Lewy bok', middle, [-1, 0, 0]).x, -28.7);
    near(hit('Prawy bok', middle, [1, 0, 0]).x, 28.7);
    near(hit('Wieniec górny', middle, [0, 1, 0]).y, 80.7);
    near(hit('Wieniec dolny', middle, [0, -1, 0]).y, 11.3);
    near(hit('Lewy bok', start + 0.8, [-1, 0, 0]).x, -28.2);
    if (grooveDepth > 0) near(hit('Lewy bok', start - 0.5, [-1, 0, 0]).x, -28.2);
    const backRow = collectCutList([scene]).find(row => row[1] === 'Plecy');
    assert.deepEqual(backRow.slice(2, 5), [3, 694, 574]);
  });
}

test('a grooved back fits within the rear rails and round-trips in millimetres', async t => {
  const data = defaultCabinet();
  data.top = {
    type: 'rail',
    front: { width: 10, orientation: 'horizontal' },
    rear: { width: 8, orientation: 'vertical' }
  };
  data.back = { type: 'grooved', thickness: 0.3, grooveDepth: 1.2 };
  assert.equal(cabinetIssue(data), null);
  const scene = createCabinet(data);
  t.after(() => disposeCabinet(scene));
  assert.equal(scene.group.getObjectByName('Wieniec górny').children.length, 2);

  const dir = await mkdtemp(join(tmpdir(), 'cubi-grooved-back-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'grooved-back.cubi');
  await files.writeProject(file, [data, defaultCabinet()], 'mm');
  const project = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(project.version, 36);
  assert.equal(project.objects[0].back.grooveDepth, 12);
  assert.deepEqual(await files.readProject(file), [data, defaultCabinet()]);
  assert.throws(() => validateProject({ ...project, version: 35 }), /CUBI 36/);

  for (const grooveDepth of [-0.1, 1.6, 60]) {
    data.back.grooveDepth = grooveDepth;
    assert.equal(cabinetIssue(data).section, 'back');
  }
});

test('individual rebate depths cut the body and margins reduce only the back panel', async t => {
  const data = defaultCabinet();
  data.back = {
    type: 'grooved', thickness: 0.3, grooveDepth: 0,
    rebateDepths: { top: 0.4, bottom: 0, left: 0.5, right: 0.8 },
    margins: { top: 0.1, bottom: 0, left: 0.1, right: 0.2 }
  };
  assert.equal(cabinetIssue(data), null);
  const scene = createCabinet(data);
  t.after(() => disposeCabinet(scene));
  scene.group.updateMatrixWorld(true);
  const back = scene.group.getObjectByName('Plecy');
  const { width, height } = back.geometry.parameters;
  near(back.position.x - width / 2, -28.6);
  near(back.position.x + width / 2, 28.8);
  near(back.position.y - height / 2, 1.8);
  near(back.position.y + height / 2, 80.5);

  function hit(part, direction) {
    const target = scene.group.getObjectByName(part);
    const ray = new Raycaster(new Vector3(0, 40, -29.85), new Vector3(...direction));
    return ray.intersectObject(target, true).find(({ object }) => object.isMesh).point;
  }
  near(hit('Lewy bok', [-1, 0, 0]).x, -28.7);
  near(hit('Prawy bok', [1, 0, 0]).x, 29);
  near(hit('Wieniec górny', [0, 1, 0]).y, 80.6);
  near(hit('Wieniec dolny', [0, -1, 0]).y, 1.8);
  assert.deepEqual(collectCutList([scene]).find(row => row[1] === 'Plecy').slice(2, 5), [3, 787, 574]);

  const dir = await mkdtemp(join(tmpdir(), 'cubi-back-rebates-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'rebates.cubi');
  await files.writeProject(file, [data], 'mm');
  const project = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(project.version, 37);
  assert.equal(project.objects[0].back.rebateDepths.left, 5);
  assert.equal(project.objects[0].back.margins.left, 1);
  assert.deepEqual(await files.readProject(file), [data]);
  assert.throws(() => validateProject({ ...project, version: 36 }), /CUBI 37/);

  data.back.margins.left = 0.6;
  assert.equal(cabinetIssue(data).section, 'back');
  delete data.back.margins;
  data.back.rebateDepths.right = 1.8;
  assert.equal(cabinetIssue(data).section, 'back');
  delete data.back.rebateDepths.right;
  assert.equal(cabinetIssue(data), null);
});

test('a grooved back can cover either full crown and shorten its rear edge to the back', t => {
  const data = defaultCabinet();
  data.legHeight = 10;
  data.back = {
    type: 'grooved', thickness: 0.3, grooveDepth: 1,
    rebateDepths: { top: 0.7, bottom: 0.4 },
    margins: { top: 0.1, bottom: 0.2, left: 0, right: 0 }
  };
  for (const overlayCrowns of [['top'], ['bottom'], ['top', 'bottom']]) {
    data.back.overlayCrowns = overlayCrowns;
    assert.equal(cabinetIssue(data), null);
    const parts = cabinetBodyBoards(data);
    const part = key => parts.find(part => part.key === 'body/' + key);
    const back = part('back').profiles[0];
    near(back.start, -29);
    near(back.end, -28.7);
    for (const end of ['top', 'bottom']) {
      const covered = overlayCrowns.includes(end);
      near(part(end).profiles[0].start, covered ? back.end : -30);
      near(part(end).profiles[0].end, 28.2);
      assert.equal(Boolean(part(end).backGroove), !covered);
    }
    near(back.points[2][1], overlayCrowns.includes('top') ? 81.9 : 80.8);
    near(back.points[0][1], overlayCrowns.includes('bottom') ? 10.2 : 11.6);
    near(part('left').profiles[0].start, -30);
    assert.ok(part('left').backGroove);
  }
  const scene = createCabinet(data);
  t.after(() => disposeCabinet(scene));
  const crownRows = collectCutList([scene]).filter(row => row[1] === 'Pełny wieniec');
  assert.equal(crownRows.length, 2);
  for (const row of crownRows) assert.deepEqual(row.slice(2, 5), [18, 564, 569]);
});

test('a covered rear rail keeps its stock and CUBI 39 saves the selected crown', async t => {
  const data = defaultCabinet();
  data.top = {
    type: 'rail',
    front: { width: 10, orientation: 'horizontal' },
    rear: { width: 8, orientation: 'vertical' }
  };
  data.back = { type: 'grooved', thickness: 0.3, grooveDepth: 1, overlayCrowns: ['top'] };
  assert.equal(cabinetIssue(data), null);
  const parts = cabinetBodyBoards(data);
  const frontRail = parts.find(part => part.key === 'body/top/0').profiles[0];
  const rearRail = parts.find(part => part.key === 'body/top/1').profiles[0];
  near(frontRail.start, 18.2);
  near(rearRail.start, -28.7);
  near(rearRail.end - rearRail.start, 1.8);

  const dir = await mkdtemp(join(tmpdir(), 'cubi-back-over-crown-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'crown.cubi');
  await files.writeProject(file, [data], 'mm');
  const project = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(project.version, 39);
  assert.deepEqual(await files.readProject(file), [data]);
  assert.throws(() => validateProject({ ...project, version: 38 }), /CUBI 39/);
});
