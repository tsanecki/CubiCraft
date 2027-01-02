import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { cabinetIssue, cabinetPostBounds, defaultCabinet, interiorBounds, validateProject } from '../src/project-data.mjs';
import { cabinetBodyBoards, cabinetBoardStock } from '../src/cabinet-body.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import files from '../src/project-file.js';

const withPost = () => ({ ...defaultCabinet(), post: { offset: 25, depth: 10, setback: 0 } });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);

test('post is optional stock, not an interior division', t => {
  const cabinet = withPost();
  assert.equal(cabinetIssue(cabinet), null);
  assert.deepEqual(interiorBounds(cabinet), interiorBounds(defaultCabinet()));
  const bounds = cabinetPostBounds(cabinet);
  near(bounds.left, -3.2);
  near(bounds.right, -1.4);
  near(bounds.bottom, 1.8);
  near(bounds.top, 80.2);
  near(bounds.front, 28.2);
  near(bounds.rear, 18.2);
  const board = cabinetBodyBoards(cabinet).find(board => board.key === 'body/post');
  assert.equal(board.axis, 'x');
  const { dimensions } = cabinetBoardStock(board);
  near(dimensions.length, 10);
  near(dimensions.width, 78.4);
  near(dimensions.thickness, 1.8);
  const item = createCabinet(cabinet);
  t.after(() => disposeCabinet(item));
  const row = collectCutList([item]).find(row => row[1] === 'Słupek montażowy');
  assert.deepEqual(row.slice(2, 7), [18, 784, 100, 2, 0]);
  assert.equal(cabinetPostBounds(defaultCabinet()), null);
  assert.ok(!cabinetBodyBoards(defaultCabinet()).some(board => board.key === 'body/post'));
});

test('post follows crowns, legs, board thickness and front setback', () => {
  const cabinet = withPost();
  cabinet.legHeight = 10;
  cabinet.post.setback = 0.5;
  cabinet.bodyBoards = { 'body/left': { thickness: 2.5 }, 'body/post': { thickness: 2.2 } };
  assert.equal(cabinetIssue(cabinet), null);
  const bounds = cabinetPostBounds(cabinet);
  near(bounds.left, -2.5);
  near(bounds.right, -0.3);
  near(bounds.bottom, 11.8);
  near(bounds.front, 27.7);
  cabinet.top = { type: 'rail', front: { width: 10, orientation: 'vertical' }, rear: { width: 10, orientation: 'horizontal' } };
  assert.equal(cabinetIssue(cabinet), null);
  near(cabinetPostBounds(cabinet).top, 72);
  cabinet.post.setback = 12;
  assert.equal(cabinetIssue(cabinet).section, 'layout');
});

test('invalid geometry and overlapping panels are rejected', () => {
  for (const post of [{ offset: -1, depth: 10, setback: 0 }, { offset: 56, depth: 10, setback: 0 },
    { offset: 25, depth: 100, setback: 0 }, { offset: 25, depth: 0, setback: 0 },
    { offset: 25, depth: 10, setback: -1 }]) {
    assert.equal(cabinetIssue({ ...defaultCabinet(), post }).section, 'layout');
  }
  const cabinet = withPost();
  cabinet.interior.items = [{ type: 'panel', axis: 'z', offset: 2, thickness: 1.8, grainRotated: false }];
  assert.match(cabinetIssue(cabinet).message, /słupek/i);
  cabinet.interior.items[0].offset = 12;
  assert.equal(cabinetIssue(cabinet), null);
  cabinet.interior.items = [{ type: 'shelves', mode: 'equal', count: 1, thickness: 1.8, sideClearance: 0 }];
  assert.match(cabinetIssue(cabinet).message, /słupek/i);
});

test('post projects use CUBI 65 and preserve units', async t => {
  const cabinet = withPost();
  cabinet.bodyBoards = { 'body/post': { thickness: 2.2 } };
  const directory = await mkdtemp(join(tmpdir(), 'cubicraft-post-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, 'post.cubi');
  for (const unit of ['mm', 'cm', 'm']) {
    await files.writeProject(file, [cabinet], unit);
    const saved = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
    assert.equal(saved.version, 65);
    assert.deepEqual(await files.readProject(file), [cabinet]);
  }
  assert.throws(() => validateProject({ format: 'cubicraft', version: 64, unit: 'mm', objects: encodeProjectLengths([cabinet], 'mm') }), /CUBI 65/);
  await files.writeProject(file, [defaultCabinet()], 'mm');
  const saved = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(file))['project.json']));
  assert.equal(saved.version, 30);
});
