import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { defaultCabinet, cabinetIssue, interiorBounds, validateProject } from '../src/project-data.mjs';
import { cornerSystemCatalog, cornerSystemModel } from '../src/corner-system-catalog.mjs';
import { cornerSystemFit } from '../src/corner-system.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import { builtInCatalog, catalogFitError, selectBuiltIn } from '../src/built-in-catalog.mjs';
import { objectLibraryPresets, defaultObjectMetadata } from '../src/object-library-data.mjs';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import files from '../src/project-file.js';

// Reference cabinets are real project schema objects, not synthetic bounds.
function cabinetFor(model, pullout=model.mount==='pullout'){
  const c=defaultCabinet(), right=model.side==='right';
  // Round up to a normal 50 mm outside-width module, respecting upper bounds.
  const outer=Math.ceil(Math.max(model.minWidth+36,model.minOuterWidth??0)/50)*50;
  c.dimensions={width:outer/10,height:82,depth:60};c.legHeight=10;
  const w=model.door/10-.1;
  c.front.sizes=right?['*',w]:[w,'*'];
  const door=pullout?{opening:'pullout'}:{opening:right?'left':'right',hinge:{kind:'parallel',angle:110,intrusion:.3}};
  c.frontBoards={'fronts/0':right?{opening:'fixed'}:door,'fronts/1':right?door:{opening:'fixed'}};
  c.interior.items=[{type:'cornerSystem',modelId:model.id,upperShelfHeight:'auto'}];
  return c;
}

test('all 34 models use the same cabinet and equipment schema and have valid reference cabinets',()=>{
  const models=Object.values(cornerSystemCatalog).filter(m=>m.magicCorner);
  assert.equal(models.length,34);
  for(const model of models){
    const modes=model.mount==='either'?[false,true]:[model.mount==='pullout'];
    for(const pullout of modes){
      const c=cabinetFor(model,pullout);
      assert.equal(cabinetIssue(c),null,`${model.id}: ${JSON.stringify(cabinetIssue(c))}`);
      const fit=cornerSystemFit(c.interior.items[0],interiorBounds(c));
      assert.equal(fit.error,undefined,`${model.id}: ${fit.error}`);
      assert.equal(fit.boxes.filter(p=>['floor','wireFloor'].includes(p.material)).length,4);
      assert.equal(fit.verifiedMotion,false);
      c.dimensions.depth=40;assert.equal(cabinetIssue(c)?.section,'interior');
    }
  }
});

test('Magic Corner selection stays parametric; no library mesh is read',async()=>{
  const m=cornerSystemModel('peka-standard-900-450-right'),c=cabinetFor(m);
  const [name,category]=objectLibraryPresets[m.id];
  const entry={id:m.id,category,...defaultObjectMetadata(m.id,name),dimensions:[84,54,48],size:84};
  const [record]=builtInCatalog([entry],[],[]);
  assert.equal(catalogFitError(record,interiorBounds(c)),'');
  const selected=await selectBuiltIn(record,interiorBounds(c),()=>{assert.fail('unexpected mesh read');},'0'.repeat(32),30);
  assert.deepEqual(selected,{type:'cornerSystem',modelId:m.id,upperShelfHeight:30});
});

test('Magic Corner hardware is rendered without board stock; CUBI 68/69 preserves model and shelf height',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'cubi-magic-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const [id,pullout,version] of [['peka-standard-900-450-right',true,69],['rejs-comfort-classic-1000-left',false,68]]){
    const m=cornerSystemModel(id),c=cabinetFor(m,pullout);c.interior.items[0].upperShelfHeight=35;
    const scene=createCabinet(c);t.after(()=>disposeCabinet(scene));
    const group=scene.group.getObjectByName(m.manufacturer+' '+m.name);
    assert.ok(group);assert.ok(group.children.length>10);
    assert.ok(group.children.every(child=>!child.userData.board));
    assert.ok(!collectCutList([scene]).some(row=>String(row[1]).includes(m.family)));
    const file=join(dir,`${id}.cubi`);
    for(const unit of ['mm','cm','m']){
      await files.writeProject(file,[c],unit);
      const zip=unzipSync(await readFile(file));
      const saved=JSON.parse(new TextDecoder().decode(zip['project.json']));
      assert.equal(saved.version,version);assert.deepEqual(await files.readProject(file),[c]);
      assert.throws(()=>validateProject({format:'cubicraft',version:version-1,unit,objects:encodeProjectLengths([c],unit)}),/CUBI/);
    }
  }
});
