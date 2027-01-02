import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultCabinet,withEquipment,cabinetIssue,validateProject,zeroInteriorMargins } from '../src/project-data.mjs';
import { encodeProjectLengths,decodeProjectLengths } from '../src/project-units.mjs';

// TANDEM 18 mm sides require the front to reach the upper cam's mounting margin.
// A -20 mm offset misses that limit by 0.25 mm; -19 mm covers it.
const innerFront={thickness:18,height:100,leftGap:2,rightGap:3,topOffset:-19,setback:5};
const boxes=[
  {type:'ballBearing',mechanism:'standard',slideThickness:12.7,thickness:18,height:120,nominalLength:'auto',frontWall:false,innerFront},
  {type:'tandem',thickness:18,height:120,nominalLength:'auto',frontWall:false,innerFront},
  {type:'movento',variant:'drawer',runnerModel:'760H',thickness:16,height:120,nominalLength:'auto',frontWall:false,innerFront}
];
const trays=['tandem','movento'].map(type=>({type,variant:'tray',runnerModel:type==='tandem'?'560H':'760H',thickness:36,nominalLength:'auto',trayLock:true,
  innerFront:{thickness:18,height:61,leftGap:2,rightGap:2,topOffset:0}}));

test('wooden internal fronts and thick trays round-trip in CUBI 63; old formats reject them',()=>{
  for(const item of [...boxes,...trays]) {
    const c=withEquipment(defaultCabinet(),[],item);
    assert.equal(cabinetIssue(c),null,item.type);
    for(const unit of ['mm','cm','m']) {
      const p={format:'cubicraft',version:63,unit,objects:encodeProjectLengths([c],unit)};
      assert.deepEqual(decodeProjectLengths(p.objects,unit)[0].interior.items[0],item);
      assert.deepEqual(validateProject(p)[0].interior.items[0],item);
      assert.throws(()=>validateProject({...p,version:62}),/CUBI 63/);
    }
  }
});
test('internal drawers can use existing divided niches, not automatically generated spacers',()=>{
  const c=defaultCabinet();
  c.interior.items=[{type:'division',axis:'vertical',mode:'equal',count:2,margins:zeroInteriorMargins(),cells:[[boxes[2]],[]]}];
  assert.equal(cabinetIssue(c),null);
  const project={format:'cubicraft',version:63,unit:'mm',objects:encodeProjectLengths([c],'mm')};
  const loaded=validateProject(project)[0];
  assert.deepEqual(loaded.interior.items[0].cells,[[boxes[2]],[]]);
  assert.throws(()=>validateProject({...project,version:62}),/CUBI 63/);
});
