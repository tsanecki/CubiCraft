import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { cabinetBodyBoards, cabinetBoardStock } from '../src/cabinet-body.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import { cabinetIssue, defaultCabinet, frontOpening, interiorBounds, validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

function rails() {
  return {
    type: 'rail',
    front: { width: 10, orientation: 'vertical' },
    rear: { width: 12, orientation: 'horizontal' }
  };
}

test('a remaining rail keeps its own dimensions, orientation and scene key', t => {
  const data = defaultCabinet();
  data.front.inset = { overlayTop: false, overlayBottom: false };
  data.top = rails();
  data.bottom = rails();
  data.top.front.enabled = false;
  data.bottom.rear.enabled = false;
  data.bodyBoards = { 'body/top/1': { thickness: 2.4 }, 'body/bottom/0': { thickness: 2 } };
  assert.equal(cabinetIssue(data), null);
  assert.equal(frontOpening(data).top, data.dimensions.height);
  assert.equal(frontOpening(data).bottom, 10);
  assert.equal(interiorBounds(data).top, data.dimensions.height - 2.4);

  const parts = cabinetBodyBoards(data).filter(part => part.parentKey);
  assert.deepEqual(parts.map(({ key, sceneKey, axis }) => [key, sceneKey, axis]), [
    ['body/bottom/0', 'body/bottom/0', 'z'],
    ['body/top/1', 'body/top/1', 'y']
  ]);
  const scene = createCabinet(data);
  t.after(() => disposeCabinet(scene));
  assert.deepEqual(collectCutList([scene]).filter(row => row[1].includes('trawersa')).map(row => row.slice(1, 3)), [
    ['przednia trawersa', 20], ['tylna trawersa', 24]
  ]);
  assert.equal(scene.group.getObjectByName('Wieniec górny').userData.sceneNode.cabinetBoard, undefined);
});

test('backs extend to the cabinet edge where a rear rail is switched off', t => {
  const data = defaultCabinet();
  data.top = rails();
  data.bottom = rails();
  data.top.rear.enabled = false;
  data.bottom.rear.enabled = false;
  data.bottom.front.enabled = false;
  for (const back of [{ type: 'inset', thickness: 0.3 }, { type: 'grooved', thickness: 0.3, grooveDepth: 1 }]) {
    data.back = back;
    assert.equal(cabinetIssue(data), null);
    const parts = cabinetBodyBoards(data);
    const rear = parts.find(part => part.key === 'body/back');
    assert.equal(cabinetBoardStock(rear).dimensions.width, data.dimensions.height);
    assert.equal(parts.find(part => part.key === 'body/top/0').backGroove, undefined);
    const scene = createCabinet(data);
    t.after(() => disposeCabinet(scene));
    assert.equal(scene.group.getObjectByName('Wieniec dolny').children.length, 0);
    assert.equal(scene.group.getObjectByName('Wieniec górny').children.length, 1);
  }
  data.top.front.orientation = 'horizontal';
  data.top.front.width = 57.8;
  assert.equal(cabinetIssue(data).section, 'crowns');
});

test('CUBI 38 preserves disabled rails and their settings, while older rails stay enabled', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-rails-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'rails.cubi');
  const old = defaultCabinet();
  old.top = rails();
  const data = structuredClone(old);
  data.top.front.enabled = false;
  data.top.rear.enabled = false;

  await files.writeProject(file, [old], 'mm');
  assert.equal(cabinetBodyBoards((await files.readProject(file))[0]).filter(part => part.parentKey === 'body/top').length, 2);
  await files.writeProject(file, [old, data], 'mm');
  const project = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(project.version, 38);
  assert.deepEqual(await files.readProject(file), [old, data]);
  assert.throws(() => validateProject({ ...project, version: 37 }), /CUBI 38/);
});
