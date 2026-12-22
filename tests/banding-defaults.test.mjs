import test from 'node:test';
import assert from 'node:assert/strict';
import { bandingFor, emptyBanding, lockedBanding, validEdgeBanding } from '../src/edge-banding-data.mjs';
import { defaultCountertop } from '../src/scene-object-data.mjs';
import { defaultShelfSideClearance, shelfWidth, upgradeShelfClearance } from '../src/shelf-clearance.mjs';

const raw = emptyBanding();
const cabinet = () => ({
  type: 'cabinet', dimensions: { depth: 60 }, boardThickness: 1.8,
  front: { thickness: 1.8, bodyGap: 0 }, back: { type: 'overlay', thickness: 1.8 },
  top: { type: 'full' }, bottom: { type: 'full' }, legHeight: 0,
  joints: { topLeft: 'side', topRight: 'side', bottomLeft: 'side', bottomRight: 'side' },
  floorSides: { left: false, right: false }, edgeBanding: {}
});
const all = { left: true, right: true, front: true, rear: true };

test('countertop front and rear are always banded, even for an old explicit setting', () => {
  const data = defaultCountertop();
  assert.deepEqual(data.edgeBanding.board, { ...raw, front: true, rear: true });
  data.edgeBanding.board = { ...raw, left: true };
  assert.deepEqual(bandingFor(data, 'board'), { ...raw, left: true, front: true, rear: true });
  assert.ok(lockedBanding(data, 'board', 'front'));
  assert.ok(lockedBanding(data, 'board', 'rear'));
  assert.ok(!lockedBanding(data, 'board', 'left'));
  assert.ok(!data.edgeBanding.board.front); // lookup does not mutate the input
});

test('facades, front-facing body edges and raw rear', () => {
  const data = cabinet();
  assert.deepEqual(bandingFor(data, 'fronts/0'), all);
  assert.deepEqual(bandingFor(data, 'fronts/12'), all);
  assert.deepEqual(bandingFor(data, 'body/back'), raw);
  assert.deepEqual(bandingFor(data, 'body/top/0'), { ...raw, front: true });
  assert.deepEqual(bandingFor(data, 'body/bottom/0'), { ...raw, front: true });
  assert.deepEqual(bandingFor(data, 'body/left'), { ...raw, left: true, right: true, front: true });
});

test('side ends covered by crowns and exposed crown ends', () => {
  const data = cabinet();
  data.joints.topLeft = 'panel';
  data.joints.bottomLeft = 'miter';
  assert.deepEqual(bandingFor(data, 'body/left'), { ...raw, front: true });
  assert.deepEqual(bandingFor(data, 'body/top/0'), { ...raw, front: true, left: true });
  assert.deepEqual(bandingFor(data, 'body/right'), { ...raw, left: true, right: true, front: true });
});

test('rails leave an exposed side end if they do not cover the whole depth', () => {
  const data = cabinet();
  data.joints.topLeft = 'panel';
  data.top = { type: 'rail', front: { orientation: 'horizontal', width: 10 },
    rear: { orientation: 'horizontal', width: 10 } };
  assert.equal(bandingFor(data, 'body/left').right, true);
  data.top.rear.width = 46.4; // body depth 56.4 cm
  assert.equal(bandingFor(data, 'body/left').right, false);
  data.back = { type: 'inset', thickness: 1.8 };
  assert.equal(bandingFor(data, 'body/left').right, true);
});

test('vertical front and rear rails use the vertical edge convention', () => {
  const data = cabinet();
  data.top = { type: 'rail', front: { orientation: 'vertical', width: 8 },
    rear: { orientation: 'vertical', width: 8 } };
  assert.deepEqual(bandingFor(data, 'body/top/0'), { ...raw, front: true, rear: true });
  assert.deepEqual(bandingFor(data, 'body/top/1'), raw);
});

test('shelves and drawer plates also work in nested divisions', () => {
  const data = cabinet();
  const key = 'interior/item/cell/1/item/cell/3/item/';
  assert.deepEqual(bandingFor(data, key + 'shelf/0'), { ...raw, front: true });
  for (const side of ['left', 'right']) {
    assert.deepEqual(bandingFor(data, key + 'side/' + side), { ...raw, right: true, front: true, rear: true });
  }
  assert.deepEqual(bandingFor(data, key + 'front'), { ...raw, front: true });
  assert.deepEqual(bandingFor(data, key + 'back'), { ...raw, front: true });
  assert.deepEqual(bandingFor(data, key + 'bottom'), { ...raw, front: true, rear: true });
  assert.deepEqual(bandingFor(data, key + 'base'), { ...raw, front: true, rear: true });
});

test('explicit choices override automatic cabinet and equipment defaults', () => {
  const data = cabinet();
  data.edgeBanding['body/left'] = { ...raw, rear: true };
  data.edgeBanding['interior/item/shelf/1'] = { ...raw };
  assert.deepEqual(bandingFor(data, 'body/left'), { ...raw, rear: true });
  assert.deepEqual(bandingFor(data, 'interior/item/shelf/1'), raw);
  assert.deepEqual(bandingFor(data, 'interior/item/shelf/2'), { ...raw, front: true });
  assert.ok(validEdgeBanding(data.edgeBanding));
});

test('shelf width deducts the clearance twice, not from depth or height', () => {
  const bounds = { left: -28.2, right: 28.2 };
  assert.equal(defaultShelfSideClearance, 0.1);
  assert.ok(Math.abs(shelfWidth(bounds, 0.1) - 56.2) < 1e-9);
  assert.ok(Math.abs(shelfWidth(bounds, 0.15) - 56.1) < 1e-9);
  assert.equal(shelfWidth(bounds, 0), 56.4);
  for (const clearance of [-1, NaN, Infinity, 28.2, 30]) {
    assert.equal(shelfWidth(bounds, clearance), null);
  }
});

test('older nested shelves preserve their original width during migration', () => {
  const old = { type: 'shelves', mode: 'equal', thickness: 1.8, count: 2 };
  const oldManual = { type: 'shelves', mode: 'manual', thickness: 1.8, gaps: ['*','*'] };
  const drawer = { type: 'tandem', thickness: 18, height: 100, nominalLength: 450 };
  const edited = { ...old, sideClearance: 0.2 };
  const items = [{ type: 'division', cells: [[old], [{ type: 'division', cells: [[drawer], [oldManual], [edited]] }]] }];
  const migrated = upgradeShelfClearance(items);
  assert.deepEqual(migrated[0].cells[0][0], { ...old, sideClearance: 0 });
  assert.deepEqual(migrated[0].cells[1][0].cells[1][0], { ...oldManual, sideClearance: 0 });
  assert.deepEqual(migrated[0].cells[1][0].cells[2][0], edited);
  assert.deepEqual(migrated[0].cells[1][0].cells[0][0], drawer);
  assert.ok(!Object.hasOwn(old, 'sideClearance'));
});
