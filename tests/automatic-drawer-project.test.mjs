import assert from 'node:assert/strict';
import test from 'node:test';
import { cabinetIssue, defaultCabinet, divisionParts, equipmentAt, interiorBounds,
  validateProject, withEquipment, zeroInteriorMargins } from '../src/project-data.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import { collectRunnerDrawers } from '../src/runner-machining.mjs';

const gtv = { type:'ballBearing', mechanism:'pushSoft', thickness:18, slideThickness:12.7,
  height:120, nominalLength:'auto' };
const tandem = { type:'tandem', thickness:16, height:150, nominalLength:'auto' };
const antaro = { type:'antaro', height:'M', nominalLength:'auto' };
const divide = (axis, cells) => ({ type:'division', axis, mode:'equal', count:cells.length,
  margins:zeroInteriorMargins(), cells });
function cabinet() {
  const c = defaultCabinet();
  c.dimensions.width = 120;
  c.interior.items = [divide('vertical', [[divide('horizontal', [[gtv],[tandem]])],[antaro]])];
  return c;
}
const lengths = c => collectRunnerDrawers(c.interior.items, interiorBounds(c), divisionParts)
  .map(({ bounds,item }) => effectiveDrawerLength(bounds,item));

test('nested automatic drawers resize in both directions without changing stored mode', () => {
  const c = cabinet();
  assert.equal(cabinetIssue(c), null);
  assert.deepEqual(lengths(c), [550,550,550]);
  c.dimensions.depth = 70;
  assert.equal(cabinetIssue(c), null);
  assert.deepEqual(lengths(c), [600,600,650]);
  c.dimensions.depth = 51;
  assert.equal(cabinetIssue(c), null);
  assert.deepEqual(lengths(c), [450,480,450]);
  c.interior.items[0].cells[0][0].margins.rear = 6;
  assert.equal(cabinetIssue(c), null);
  assert.deepEqual(lengths(c), [400,420,450]);
  assert.equal(equipmentAt(c,[0,0]).item.nominalLength,'auto');
  c.dimensions.depth = 20;
  assert.match(cabinetIssue(c).message,/Szuflada/);
});

test('depth subdivisions and back/front changes affect effective depth, not external cabinet size', () => {
  const c = defaultCabinet();
  c.dimensions.depth = 100;
  c.interior.items = [divide('depth',[[tandem],[gtv]])];
  assert.equal(cabinetIssue(c), null);
  assert.deepEqual(lengths(c),[480,450]);
  c.dimensions.depth = 104;
  assert.deepEqual(lengths(c),[500,500]);
  c.interior.items[0].margins.rear = 5;
  assert.deepEqual(lengths(c),[480,450]);
  c.dimensions.depth = 102.5;
  c.interior.items[0].margins.rear = 0;
  assert.deepEqual(lengths(c),[480,450]);
  c.back = {type:'none'};
  assert.deepEqual(lengths(c),[500,500]);
  c.front.bodyGap = 2;
  assert.deepEqual(lengths(c),[480,450]);
});

test('manual length stays fixed and must still fit', () => {
  const c = withEquipment(cabinet(),[0,0],{...gtv,nominalLength:450});
  c.dimensions.depth = 70;
  assert.equal(cabinetIssue(c),null);
  assert.deepEqual(lengths(c),[450,600,650]);
  c.dimensions.depth = 44;
  assert.match(cabinetIssue(c).message,/prowadnicach kulkowych/);
  const restored = withEquipment(c,[0,0],gtv);
  assert.equal(cabinetIssue(restored),null);
  assert.equal(lengths(restored)[0],400);
});

test('format 58 preserves auto in nested items in all project units; older formats reject it', () => {
  const c = cabinet();
  for (const unit of ['mm','cm','m']) {
    const project = {format:'cubicraft',version:58,unit,objects:encodeProjectLengths([c],unit)};
    assert.equal(project.objects[0].interior.items[0].cells[0][0].cells[0][0].nominalLength,'auto');
    const [decoded] = validateProject(JSON.parse(JSON.stringify(project)));
    assert.deepEqual(decoded,c);
    decoded.dimensions.depth = 70;
    assert.deepEqual(lengths(decoded),[600,600,650]);
    assert.throws(()=>validateProject({...project,version:57}),/CUBI 58/);
  }
  const manual = defaultCabinet();
  manual.interior.items = [{ ...tandem, nominalLength:450 }];
  assert.deepEqual(validateProject({format:'cubicraft',version:30,unit:'mm',
    objects:encodeProjectLengths([manual],'mm')}),[manual]);
});
