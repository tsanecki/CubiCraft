import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCabinet, frontOpening, frontDivisionParts, frontLayout, divisionParts, zeroInteriorMargins } from '../src/project-data.mjs';
import { createDivisionPreview, projectDivisionBounds } from '../src/division-preview.js';

const margins = { top: 0, bottom: 0, left: 0, right: 0 };
const space = { left: 0, right: 60, top: 80, bottom: 0, front: 55, rear: 0 };

test('front preview includes empty and nested fields and shares the final front geometry', () => {
  const cabinet = defaultCabinet();
  const child = { type: 'frontDivision', id: 'nested', direction: 'vertical', gap: 1,
    sizes: [30, '*'], margins, cells: [{ type: 'front', id: 'upper' }, null] };
  const division = { type: 'frontDivision', id: 'root', direction: 'horizontal', gap: 2,
    sizes: [20, '*', '*'], margins: { ...margins, left: -2 },
    cells: [{ type: 'front', id: 'left' }, null, child] };
  cabinet.front.division = division;
  const opening = frontOpening(cabinet);
  const parts = frontDivisionParts(opening, division);
  assert.deepEqual(parts.map(({ left, right }) => [left, right]), [[-32, -12], [-10, 9], [11, 30]]);
  const nested = frontDivisionParts(parts[2], child);
  assert.deepEqual(nested.map(({ bottom, top }) => [bottom, top]), [[52, 82], [0, 51]]);
  const layout = frontLayout(cabinet);
  assert.equal(layout.cells[1], null);
  assert.deepEqual(layout.cells[2].cells[0], { type: 'front', id: 'upper', width: 19, height: 30, x: 20.5, y: 67 });
  assert.equal(layout.cells[2].cells[1], null);
  assert.equal(frontDivisionParts(opening, { ...division, sizes: [100, '*'] }), null);
  assert.equal(frontDivisionParts(opening, { ...division, sizes: [NaN, '*'] }), null);
});

test('interior preview projects left-right, top-bottom and front-rear in model order', () => {
  const item = { type: 'division', mode: 'equal', count: 2, margins: zeroInteriorMargins() };
  const parts = axis => divisionParts(space, { ...item, axis }).map(p => projectDivisionBounds(p, axis));
  assert.deepEqual(parts('horizontal').map(p => [p.left, p.right]), [[0, 30], [30, 60]]);
  assert.deepEqual(parts('vertical').map(p => [p.top, p.bottom]), [[80, 40], [40, 0]]);
  assert.deepEqual(parts('depth').map(p => [p.left, p.right]), [[-55, -27.5], [-27.5, -0]]);
  const manual = { ...item, axis: 'depth', mode: 'manual', sizes: [10, '*'] };
  const depthParts = divisionParts(space, manual);
  assert.deepEqual(depthParts.map(p => [p.front, p.rear]), [[55, 45], [45, 0]]);
});

// Minimal SVG DOM double: test selection handlers without a browser dependency.
class Node {
  constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.listeners = {}; this.dataset = {}; }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'data-index') this.dataset.index = String(value);
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  focus() { document.activeElement = this; }
}

test('click and keyboard choose the correct preview cell; invalid layout clears stale hit areas', t => {
  const old = globalThis.document;
  globalThis.document = { createElementNS: (_ns, tag) => new Node(tag), createElement: tag => new Node(tag), activeElement: null };
  t.after(() => { if (old === undefined) delete globalThis.document; else globalThis.document = old; });
  const host = new Node('div');
  const chosen = [];
  const preview = createDivisionPreview(host, index => { chosen.push(index); preview.select(index); });
  const settings = { bounds: space, parts: divisionParts(space, { axis: 'horizontal', mode: 'equal', count: 2, margins: zeroInteriorMargins() }),
    axis: 'horizontal', selected: 0, labels: i => 'Pole ' + (i+1), occupied: i => i === 1 };
  preview.render(settings);
  const svg = host.children[0];
  const [, first, second] = svg.children;
  assert.equal(first.attributes['aria-pressed'], 'true');
  assert.equal(second.children[1].attributes.class, 'occupied');
  second.listeners.click();
  assert.equal(second.attributes['aria-pressed'], 'true');
  assert.equal(first.attributes['aria-pressed'], 'false');
  let prevented = false;
  first.listeners.keydown({ key: ' ', preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(chosen, [1, 0]);
  first.focus();
  preview.render(settings);
  assert.equal(document.activeElement, svg.children[1]);
  preview.render({ ...settings, parts: null });
  assert.equal(svg.children.length, 1);
  assert.equal(svg.children[0].tag, 'text');
});
