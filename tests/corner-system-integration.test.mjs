import test from 'node:test';
import assert from 'node:assert/strict';
import { cabinetIssue, interiorBounds, cabinetPostBounds, validateProject, divisionParts, zeroInteriorMargins } from '../src/project-data.mjs';
import { cornerSystemFit } from '../src/corner-system.mjs';
import { encodeProjectLengths, decodeProjectLengths } from '../src/project-units.mjs';
import { builtInCatalog, catalogFitError, selectBuiltIn } from '../src/built-in-catalog.mjs';
import { objectLibraryPresets, defaultObjectMetadata } from '../src/object-library-data.mjs';
import { objectPath } from '../src/object-library-tree.mjs';

import { testCabinet } from './fixtures/corner-system.mjs';

for(const id of ['trigon-2024-450-right','trigon-2024-450-left','lemans2-2022-450-right','lemans2-2022-450-left']){
  test(`${id} fits the actual cabinet schema with both mountings`,()=>{
    for(const kind of ['parallel','standard']){
      const c=testCabinet(id,kind);
      assert.equal(cabinetIssue(c),null,JSON.stringify(cabinetIssue(c)));
      const fit=cornerSystemFit(c.interior.items[0],interiorBounds(c));
      assert.equal(fit.error,undefined,fit.error);
      assert.equal(Boolean(cabinetPostBounds(c)),kind==='standard');
      c.dimensions.depth=40;assert.equal(cabinetIssue(c)?.section,'interior');
    }
  });
}

test('new catalogue entries are grouped and selected parametrically, not as libraryObject mesh',async()=>{
  const id='trigon-2024-450-right', c=testCabinet(id);
  const [name,category]=objectLibraryPresets[id];
  const entry={id,category,...defaultObjectMetadata(id,name),dimensions:[84,72,48],size:84};
  assert.equal(objectPath(entry).sub,'cornerSystems');
  const [record]=builtInCatalog([entry],[],[]);
  assert.equal(catalogFitError(record,interiorBounds(c)),'');
  let reads=0;
  const selected=await selectBuiltIn(record,interiorBounds(c),()=>{reads++;throw new Error('unexpected mesh read');},'0'.repeat(32),40);
  assert.equal(reads,0);assert.deepEqual(selected,{type:'cornerSystem',modelId:id,upperShelfHeight:40});
  const division={type:'division',axis:'horizontal',mode:'equal',count:2,margins:zeroInteriorMargins(),cells:[[],[]]};
  const part=divisionParts(interiorBounds(c),division)[0];
  assert.match(catalogFitError(record,part),/całego wnętrza/);
});

test('CUBI 68 validates and converts manual shelf height, older versions reject the new type',()=>{
  const c=testCabinet('lemans2-2022-450-right','standard');
  c.interior.items[0].upperShelfHeight=40.5;
  for(const unit of ['mm','cm','m']){
    const objects=encodeProjectLengths([c],unit);
    assert.deepEqual(decodeProjectLengths(objects,unit),[c]);
    assert.deepEqual(validateProject({format:'cubicraft',version:68,unit,objects}),[c]);
    assert.throws(()=>validateProject({format:'cubicraft',version:67,unit,objects}),/CUBI 68/);
    const removed=encodeProjectLengths([{...c,removedParts:['body/post']}],unit);
    assert.throws(()=>validateProject({format:'cubicraft',version:68,unit,objects:removed}),/Usuń system/);
  }
});

test('cabinet with concealed board, decorative fixed front and moving door in both orientations',()=>{
  for(const id of ['trigon-2024-450-right','trigon-2024-450-left','lemans2-2022-450-right','lemans2-2022-450-left']){
    for(const kind of ['parallel','standard']){
      const c=testCabinet(id,kind), right=id.endsWith('right');
      const old=cornerSystemFit(c.interior.items[0],interiorBounds(c));
      const door=c.frontBoards[right?'fronts/1':'fronts/0'];
      const oldPost=cabinetPostBounds(c);
      c.front.sizes=right?['*',6,c.front.sizes[1]]:[c.front.sizes[0],6,'*'];
      c.frontBoards=right?{'fronts/0':{opening:'fixed'},'fronts/1':{opening:'fixed'},'fronts/2':door}
        :{'fronts/0':door,'fronts/1':{opening:'fixed'},'fronts/2':{opening:'fixed'}};
      assert.equal(cabinetIssue(c),null,`${id} ${kind}: ${JSON.stringify(cabinetIssue(c))}`);
      const actual=cornerSystemFit(c.interior.items[0],interiorBounds(c));
      assert.equal(actual.opening.blindFrontId,'1');
      assert.ok(Math.abs(actual.aperture-old.aperture)<1e-7);
      assert.deepEqual(cabinetPostBounds(c),oldPost);
    }
  }
});
