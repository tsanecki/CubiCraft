import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { boardDimensions, collectCutList } from '../src/cut-list.mjs';
import { assignMaterial } from '../src/material-assignments.js';
import ods from '../src/cut-list-ods.cjs';
const flags = { left: true, right: false, front: true, rear: true };
test('height and edge counts follow the grain even when the width is larger', () => {
  assert.deepEqual(boardDimensions({ x:60, y:1.8, z:40 }, { axis: 'y' }, flags), [18,600,400,2,1]);
  assert.deepEqual(boardDimensions({ x:40, y:1.8, z:60 }, { axis: 'y' }, flags), [18,400,600,2,1]);
  assert.deepEqual(boardDimensions({ x:40, y:1.8, z:60 }, { axis: 'y', grainRotated: true }, flags), [18,600,400,1,2]);
  assert.deepEqual(boardDimensions({ x:1.8, y:80, z:56 }, { axis: 'x' }, flags), [18,800,560,2,1]);
  assert.deepEqual(boardDimensions({ x:72, y:40, z:1.8 }, { axis: 'z', key: 'fronts/0' }, flags), [18,400,720,1,2]);
});
test('cut list keeps hidden boards, groups profile slices, and resolves project material overrides', () => {
  function item(name, type, specs) {
    const group = new THREE.Group();
    group.name = name;
    for (const [key, label, width, depth, offset = 0] of specs) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 1.8, depth));
      mesh.name = label;
      mesh.visible = false;
      mesh.position.x = width / 2 + offset;
      mesh.userData.board = { key, axis: 'y' };
      group.add(mesh);
    }
    return { group, data: { type, edgeBanding: {} } };
  }
  const cabinet = item('Szafka 2', 'cabinet', [
    ['interior/shelf/0', 'Półka', 56, 50], ['body/top/0', 'Wieniec', 20, 50], ['body/top/0', 'Wieniec', 36, 50, 20]
  ]);
  const worktop = item('Blat 1', 'countertop', [['board', 'Płyta blatu', 100, 60]]);
  assignMaterial(cabinet.group, 'boards-h1180');
  assignMaterial(cabinet.group.children[0], 'custom-kaszmir');
  assignMaterial(worktop.group.children[0], 'missing-worktop');
  const materials = [{ id: 'boards-h1180', name: 'Dąb Halifax' }, { id: 'custom-kaszmir', name: 'Mój kaszmir' }];
  assert.deepEqual(collectCutList([cabinet, worktop], materials), [
    ['Blat 1', 'Płyta blatu', 18,1000,600,2,0,'missing-worktop'],
    ['Szafka 2', 'Półka', 18,560,500,1,0,'Mój kaszmir'],
    ['', 'Wieniec', 18,560,500,1,0,'Dąb Halifax']
  ]);
});
test('ODS XML has numeric dimensions and escapes names as text',()=>{
  const rows=[['Szafka & 1','=1+2 <front>',18,600,400,2,1,'']];
  const content=ods.contentXml(rows);
  assert.match(content,/Szafka &amp; 1/);
  assert.match(content,/=1\+2 &lt;front&gt;/);
  assert.match(content,/office:value-type="float" office:value="600"/);
  assert.doesNotMatch(content,/table:formula/);
  assert.match(content, />Wysokość<.*>Szerokość<.*>Oklejanie po wysokości<.*>Materiał</);
  assert.equal(Object.keys(ods.archiveEntries(rows))[0],'mimetype');
  assert.equal(ods.archiveEntries(rows).mimetype[1].level,0);
  assert.throws(()=>ods.contentXml([['a','b',18,600,400,3,0,'']]));
});
