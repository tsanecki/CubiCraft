import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defaultCabinet, interiorBounds, cabinetIssue, zeroInteriorMargins, equipmentAt } from '../src/project-data.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';

const drawers = [
  { type:'ballBearing', mechanism:'pushSoft', thickness:18, slideThickness:12.7, height:120, nominalLength:'auto' },
  { type:'tandem', thickness:18, height:150, nominalLength:'auto' },
  { type:'antaro', height:'M', nominalLength:'auto' }
];

function cabinet(drawer, depth = 60) {
  const c = defaultCabinet();
  c.dimensions.depth = depth;
  c.interior.items = [structuredClone(drawer)];
  return c;
}

test('CUBI archive writes and reloads automatic lengths, including nested equipment', async t => {
  const { default:files } = await import('../src/project-file.js');
  const { unzipSync } = await import('fflate');
  const directory = await mkdtemp(join(tmpdir(),'cubi-auto-drawer-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const path = join(directory,'drawers.cubi');
  const c = defaultCabinet();
  c.interior.items = [{ type:'division', axis:'vertical', mode:'equal', count:3,
    margins:zeroInteriorMargins(), cells:drawers.map(item=>[structuredClone(item)]) }];
  assert.equal(cabinetIssue(c),null);
  for (const unit of ['mm','cm','m']) {
    await files.writeProject(path,[c],unit);
    const stored = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(path))['project.json']));
    assert.equal(stored.version,58);
    assert.ok(stored.objects[0].interior.items[0].cells.every(cell=>cell[0].nominalLength==='auto'));
    const objects = await files.readProject(path);
    assert.deepEqual(objects,[c]);
    objects[0].dimensions.depth = 70;
    const lengths = drawers.map((_,i)=>{
      const { item,bounds } = equipmentAt(objects[0],[i]);
      return effectiveDrawerLength(bounds,item);
    });
    assert.deepEqual(lengths,[600,600,650]);
  }
  const manual = cabinet({ ...drawers[1], nominalLength:450 });
  await files.writeProject(path,[manual],'mm');
  const stored = JSON.parse(new TextDecoder().decode(unzipSync(await readFile(path))['project.json']));
  assert.equal(stored.version,30);
  assert.deepEqual(await files.readProject(path),[manual]);
});

test('real cabinet meshes and cut-list blanks match the equivalent fixed-length drawer after a resize', async () => {
  const { createCabinet, disposeCabinet } = await import('../src/cabinet.js');
  const { collectCutList } = await import('../src/cut-list.mjs');
  function rows(c) {
    assert.equal(cabinetIssue(c),null);
    const model = createCabinet(c);
    try { return collectCutList([model]); }
    finally { disposeCabinet(model); }
  }
  for (const drawer of drawers) {
    const c = cabinet(drawer,48);
    const before = rows(c);
    for (const depth of [48,70,48]) {
      c.dimensions.depth = depth;
      const length = effectiveDrawerLength(interiorBounds(c),drawer);
      assert.deepEqual(rows(c),rows(cabinet({...drawer,nominalLength:length},depth)));
    }
    assert.deepEqual(rows(c),before);
    assert.notDeepEqual(rows(cabinet(drawer,70)),before);
    assert.equal(c.interior.items[0].nominalLength,'auto');
  }
});
