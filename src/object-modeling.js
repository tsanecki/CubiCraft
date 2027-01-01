import * as THREE from 'three';
import { packMesh } from './external-object.js';
import { objectBooleanGeometry } from './solid-machining.mjs';
import { lengthUnit } from './display-units.js';
import { convertLength } from './length-units.mjs';
import { basicBoardError, basicShapeError, externalObjectError } from './scene-object-data.mjs';

export const modelable = item => ['basicBoard', 'basicShape', 'externalObject'].includes(item?.data.type);

// Only the actual body, not outlines, edge-band overlays or scene helpers.
function bodyGroup(item, world = false) {
  const root = item.group;
  root.updateWorldMatrix(true, true);
  const key = {basicBoard: 'panel', basicShape: 'shape', externalObject: 'mesh'}[item.data.type];
  const mesh = root.children.find(child => child.isMesh && child.userData.sceneNode?.key === key);
  if (!mesh) throw new Error('Nie znaleziono siatki obiektu.');
  const group = new THREE.Group();
  const copy = new THREE.Mesh(mesh.geometry, mesh.material);
  copy.matrixAutoUpdate = false;
  copy.matrix.copy(world ? mesh.matrixWorld : root.matrixWorld.clone().invert().multiply(mesh.matrixWorld));
  group.add(copy);
  return group;
}

export function localModelBounds(item) {
  return new THREE.Box3().setFromObject(bodyGroup(item), true);
}

export function localModelSize(item) {
  return localModelBounds(item).getSize(new THREE.Vector3()).toArray();
}

function packedRecord(model, name, position, rotation) {
  const data = {type: 'externalObject', name: name.slice(0,255),
    assetId: crypto.randomUUID().replaceAll('-', ''), size: model.span,
    position: {x:position.x,y:position.y,z:position.z}, rotation, hiddenParts: []};
  const error = externalObjectError(data);
  if (error) throw new Error(error);
  return {data, bytes:model.bytes};
}

export function scaledModel(item, factors) {
  if (factors.some(v => !Number.isFinite(v) || v <= 0)) throw new Error('Skala musi być dodatnia.');
  const [x,y,z] = factors, data = structuredClone(item.data), d = data.dimensions;
  const equal = (a,b) => Math.abs(a-b) <= 1e-9*Math.max(a,b);
  if (data.type === 'basicBoard' && !data.machining?.length && !data.booleanMachining?.length && !item.fittedCuts?.length) {
    data.dimensions = {length:d.length*x,width:d.width*z,thickness:d.thickness*y};
    const error = basicBoardError(data); if (error) throw new Error(error);
    return {data};
  }
  if (data.type === 'basicShape' && (data.shape === 'box' || (equal(x,z) && (data.shape !== 'sphere' || equal(x,y))))) {
    if (data.shape === 'box') data.dimensions = {length:d.length*x,width:d.width*z,height:d.height*y};
    else { d.diameter *= x; if ('height' in d) d.height *= y; }
    const error = basicShapeError(data); if (error) throw new Error(error);
    return {data};
  }
  const group = bodyGroup(item);
  group.scale.set(x,y,z);
  const model = packMesh(group);
  const position = model.origin.clone().applyMatrix4(item.group.matrixWorld);
  const q = item.group.getWorldQuaternion(new THREE.Quaternion());
  return packedRecord(model, item.group.name, position, {x:q.x,y:q.y,z:q.z,w:q.w});
}

export function booleanModel(a,b,mode) {
  const left = packMesh(bodyGroup(a,true)), right = packMesh(bodyGroup(b,true));
  const geometry = objectBooleanGeometry(left,right,mode);
  const material = new THREE.MeshStandardMaterial({color:0x7daac7});
  const mesh = new THREE.Mesh(geometry,material);
  try {
    const model = packMesh(mesh);
    return packedRecord(model, mode === 'subtract' ? 'Różnica' : 'Część wspólna',
      model.origin,{x:0,y:0,z:0,w:1});
  } finally { geometry.dispose(); material.dispose(); }
}

export function showScaleDialog(item, commit) {
  const original = localModelSize(item);
  const dialog = document.createElement('dialog');
  dialog.dataset.objectScale = '';
  dialog.className = 'modal';
  dialog.setAttribute('aria-labelledby', 'objectScaleTitle');
  dialog.innerHTML = `<form><div class="modal-header"><h2 id="objectScaleTitle">Skaluj obiekt</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button></div>
    <label>Tryb <select name="mode"><option value="size">Wymiar docelowy</option><option value="percent">Procent wymiaru początkowego</option></select></label>
    <label><input type="checkbox" name="locked" checked> Zachowaj proporcje</label>
    <p class="modal-intro">Osie lokalne obiektu. 100% oznacza rozmiar w chwili otwarcia okna.</p>
    <div class="cabinet-fields" data-axes></div><p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
    <button type="submit" class="primary-button">Skaluj</button></div></form>`;
  const form = dialog.querySelector('form'), mode = form.elements.mode, locked = form.elements.locked;
  const fields = [], factors = [1,1,1];
  for (const [i,axis] of ['X','Y','Z'].entries()) {
    const label = document.createElement('label'), title = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'number'; input.step = 'any'; input.required = true; input.min = '0.000001';
    label.append(title,input); form.querySelector('[data-axes]').append(label); fields.push({input,title,axis});
    input.oninput = () => {
      const value = input.valueAsNumber;
      if (!(value > 0)) return;
      const factor = mode.value === 'percent' ? value/100 : convertLength(value,lengthUnit(),'cm')/original[i];
      if (!Number.isFinite(factor) || factor <= 0) return;
      factors[i] = factor;
      if (locked.checked) factors.fill(factor);
      if (locked.checked) render(i);
    };
  }
  function render(skip=-1) {
    fields.forEach(({input,title,axis},i) => {
      const percent = mode.value === 'percent';
      title.textContent = axis+' ('+(percent?'%':lengthUnit())+') ';
      input.disabled = original[i] === 0 && !percent;
      if (i !== skip) input.value = input.disabled ? 0 : percent ? factors[i]*100 : Number(convertLength(original[i]*factors[i],'cm',lengthUnit()).toPrecision(12));
    });
  }
  mode.onchange = () => render();
  locked.onchange = () => { if (locked.checked) factors.fill(factors[0]); render(); };
  for (const button of form.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    try {
      fields.forEach(({input},i) => {
        if (input.disabled) return;
        const value = input.valueAsNumber;
        factors[i] = mode.value === 'percent' ? value/100 : convertLength(value,lengthUnit(),'cm')/original[i];
      });
      if (locked.checked) { const i = fields.findIndex(({input}) => !input.disabled); factors.fill(factors[i]); }
      commit(scaledModel(item,factors)); dialog.close();
    }
    catch (error) { const message = form.querySelector('[data-error]'); message.textContent = error.message; message.hidden = false; }
  };
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  render(); document.body.append(dialog); dialog.showModal();
}
