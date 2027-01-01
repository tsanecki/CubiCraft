import test from 'node:test';
import assert from 'node:assert/strict';
import { beginMaterialDrag, endMaterialDrag, bindMaterialDrop, materialType } from '../src/material-drop.mjs';

function fixture() {
  const handlers = new Map(), assigned = [], previews = [];
  const canvas = { addEventListener: (type, handler) => handlers.set(type, handler) };
  let cleared = 0, prevented = 0;
  const transfer = {
    types: [materialType],
    setData(type, id) { assert.equal(type, materialType); this.id = id; },
    getData() { return this.id; }
  };
  const event = { dataTransfer: transfer, preventDefault() { prevented++; }, part: 'left' };
  bindMaterialDrop(canvas, {
    pick: (e, id) => id === 'oak' ? e.part : null,
    preview: part => previews.push(part), clear: () => cleared++,
    assign: (part, id) => assigned.push([part, id])
  });
  return { event, transfer, assigned, previews, emit: type => handlers.get(type)(event),
    get cleared() { return cleared; }, get prevented() { return prevented; } };
}

test('drag preview uses local ID even when payload is protected; drop picks final part', () => {
  const f = fixture();
  beginMaterialDrag(f.event, 'oak');
  const read = f.transfer.getData;
  f.transfer.getData = () => { throw new Error('protected'); };
  f.emit('dragover');
  assert.deepEqual(f.previews, ['left']);
  assert.equal(f.transfer.dropEffect, 'copy');
  assert.deepEqual(f.assigned, []);
  f.transfer.getData = read;
  f.event.part = 'right';
  f.emit('drop');
  assert.deepEqual(f.assigned, [['right', 'oak']]);
  assert.equal(f.cleared, 1);
});

test('invalid targets clear preview and never receive material', () => {
  const f = fixture();
  beginMaterialDrag(f.event, 'oak');
  f.event.part = null;
  f.emit('dragover');
  assert.deepEqual(f.previews, [null]);
  assert.equal(f.transfer.dropEffect, 'none');
  f.emit('drop');
  assert.deepEqual(f.assigned, []);
  assert.equal(f.cleared, 1);
});

test('leave and cancellation clear hover; unrelated payload is ignored', () => {
  const f = fixture();
  beginMaterialDrag(f.event, 'oak');
  f.emit('dragover');
  f.emit('dragleave');
  assert.equal(f.cleared, 1);
  endMaterialDrag();
  f.emit('dragover');
  assert.equal(f.previews.at(-1), null);
  f.transfer.types = ['Files'];
  const before = f.prevented;
  f.emit('dragover');
  f.emit('drop');
  assert.equal(f.prevented, before);
  assert.deepEqual(f.assigned, []);
});
