import { readLength, formatSize } from './display-units.js';
import * as THREE from 'three';
import { modelable, localModelBounds } from './object-modeling.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { validScenePosition, scenePositionLimit } from './scene-object-data.mjs';
import { nearestSnap } from './corner-snap.mjs';
import { outline } from './dimension-pick.js';
import { roomSnapSurfaces, snapToRoom } from './room-snap.mjs';
import { visibleInScene } from './scene-nodes.js';
import { writeItemPose } from './selection-transform.mjs';

// Nominal oriented envelope: corners remain attached to the object after rotation.
function cornersOf(item) {
  if (item.members) {
    item.group.updateMatrixWorld(true);
    const inverse = item.group.matrixWorld.clone().invert();
    const bounds = new THREE.Box3();
    for (const member of item.members.filter(visible)) {
      for (const point of cornersOf(member)) bounds.expandByPoint(point.applyMatrix4(inverse));
    }
    return Array.from({ length: 8 }, (_, i) => new THREE.Vector3(
      i & 1 ? bounds.max.x : bounds.min.x,
      i & 2 ? bounds.max.y : bounds.min.y,
      i & 4 ? bounds.max.z : bounds.min.z
    ).applyMatrix4(item.group.matrixWorld));
  }
  const d = item.dimensions ?? item.data.dimensions;
  const w = d.length ?? d.width ?? d.diameter, h = d.height ?? d.thickness ?? d.diameter, depth = d.depth ?? d.width ?? d.diameter;
  item.group.updateMatrixWorld(true);
  return Array.from({length:8},(_,i)=>new THREE.Vector3(
    (i&1 ? 1 : -1)*w/2, i&2 ? h : 0, (i&4 ? 1 : -1)*depth/2
  ).applyMatrix4(item.group.matrixWorld));
}
const visible = item => {
  if (item?.members) return item.members.some(visible);
  if (!item || !visibleInScene(item.group)) return false;
  let mesh = false;
  item.group.traverseVisible(node => { if (node.isMesh) mesh = true; });
  return mesh;
};

export function setupRotationTool({ scene, camera, canvas, controls, selectButton, moveButton, rotateButton,
  scaleButton, scaleHint, onScale, selectOptions, selectPartButton, selectPartHint,
  dimensionButton, freeDimensionButton, angleDimensionButton, seriesDimensionButton, dimensionOptions, dimensions,
  hint, moveHint, panel, layer, snapButtons, getItems, getRoom, canSwitch, onChange, onRedraw }) {
  const transform = new TransformControls(camera, canvas);
  // Own pointer routing: orbit controls must never handle a gizmo gesture.
  transform.disconnect();
  canvas.style.touchAction = 'none';
  transform.setMode('rotate');
  transform.setSpace('world');
  transform.setSize(0.9);
  const helper = transform.getHelper();
  scene.add(helper);
  const axes = ['x','y','z'];
  const [displacement, angles] = Array.from(panel.querySelectorAll('fieldset'), fieldset => [...fieldset.querySelectorAll('input')]);
  const rotationLabel = panel.querySelector('[data-rotation-label]');
  const markers = Array.from({length:8},()=>{
    const marker = document.createElement('span');
    marker.className = 'corner-handle'; layer.append(marker); return marker;
  });
  const targetMarker = document.createElement('span');
  targetMarker.className = 'snap-target'; layer.append(targetMarker);
  let mode = 'select', selected = null, gesture = null, target = null, baseline = [];
  let dimensionHold, openedOnHold = false;
  let selectHold, selectOpenedOnHold = false;
  const dimensionModes = { dimension: 'axis', 'dimension-free': 'free', 'dimension-angle': 'angle', 'dimension-series': 'series' };
  const subtools = [[freeDimensionButton, 'dimension-free'], [angleDimensionButton, 'dimension-angle'],
    [seriesDimensionButton, 'dimension-series']];
  const measuring = () => Boolean(dimensionModes[mode]);
  const selecting = () => mode === 'select' || mode === 'select-part';
  const raycaster = new THREE.Raycaster();
  const snap = held => transform.setRotationSnap(held ? Math.PI/4 : null);
  const pointer = event => {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX-rect.left)/rect.width*2-1,
      y: 1-(event.clientY-rect.top)/rect.height*2, button:event.button };
  };
  function project(v) {
    const p = v.clone().project(camera);
    if (p.z < -1 || p.z > 1) return null;
    return [(p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2,p.z];
  }
  function showMarker(marker, p) {
    marker.hidden = !p;
    if (p) marker.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%)`;
  }
  function scaleCorners() {
    const box = gesture?.kind === 'scale' ? gesture.bounds : localModelBounds(selected);
    selected.group.updateWorldMatrix(true, false);
    return Array.from({length:8}, (_,i) => new THREE.Vector3(
      i&1 ? box.max.x : box.min.x, i&2 ? box.max.y : box.min.y,
      i&4 ? box.max.z : box.min.z).applyMatrix4(selected.group.matrixWorld));
  }
  function update() {
    camera.updateMatrixWorld(true);
    const points = !visible(selected) ? [] : mode === 'move' ? cornersOf(selected)
      : mode === 'scale' && modelable(selected) ? scaleCorners() : [];
    markers.forEach((marker,i)=>showMarker(marker,points[i] ? project(points[i]) : null));
    showMarker(targetMarker,target ? project(target) : null);
  }
  function refreshFields() {
    if (!selected) return;
    const e = new THREE.Euler().setFromQuaternion(selected.group.quaternion,'XYZ');
    baseline = axes.map(axis => String(Number(THREE.MathUtils.radToDeg(e[axis]).toFixed(5))));
    angles.forEach((field, i) => { field.value = baseline[i]; });
    for (const field of displacement) {
      field.value = '0';
      field.setCustomValidity('');
    }
  }
  function sync() {
    const available = visible(selected);
    if (mode === 'rotate' && available) {
      if (transform.object !== selected.group) transform.attach(selected.group);
      transform.enabled = true;
    } else { transform.detach(); transform.enabled = false; }
    for (const [button,value] of [[selectPartButton,'select-part'],[moveButton,'move'],[rotateButton,'rotate'],[scaleButton,'scale'],...subtools])
      button.setAttribute('aria-pressed',String(mode===value));
    selectButton.setAttribute('aria-pressed', String(selecting()));
    selectButton.toggleAttribute('data-individual', mode === 'select-part');
    selectButton.title = mode === 'select-part'
      ? 'Wybór indywidualny (I) · Kliknij, aby przełączyć na wybór obiektów'
      : 'Wybór obiektów (V) · Przytrzymaj, aby wybrać wariant';
    selectButton.setAttribute('aria-label', mode === 'select-part' ? 'Wybór indywidualny · Przełącz na wybór obiektów' : 'Wybór obiektów');
    selectPartHint.classList.toggle('hidden', mode !== 'select-part');
    dimensionButton.setAttribute('aria-pressed', String(measuring()));
    dimensionButton.dataset.variant = dimensionModes[mode] ?? 'axis';
    const subtool = subtools.find(([, tool]) => tool === mode)?.[0].title;
    dimensionButton.title = subtool ? subtool + ' · Kliknij, aby przełączyć na wymiar osiowy'
      : 'Wymiar osiowy (D) · Przytrzymaj, aby wybrać narzędzie wymiarowania';
    dimensionButton.setAttribute('aria-label', subtool ? subtool + ' · Przełącz na wymiar osiowy' : 'Wymiar osiowy');
    hint.classList.toggle('hidden',mode!=='rotate');
    moveHint.classList.toggle('hidden',mode!=='move');
    scaleHint.classList.toggle('hidden',mode!=='scale');
    if (mode === 'scale') scaleHint.textContent = modelable(selected) ? 'Skalowanie: przeciągnij narożnik. Shift · proporcje. Alt · bez przyciągania.' : 'Wybierz płytę, bryłę podstawową lub importowany obiekt.';
    panel.classList.toggle('hidden',selecting()||measuring()||mode==='scale'||!available);
    rotationLabel.textContent = selected?.members ? 'Obrót względem wyboru XYZ (°)' : 'Obrót XYZ (°)';
    if (available) refreshFields();
    update();
  }
  function closeDimensionOptions() {
    clearTimeout(dimensionHold);
    dimensionOptions.hidden = true;
    dimensionButton.setAttribute('aria-expanded', 'false');
  }
  function openDimensionOptions() {
    if (gesture || !canSwitch()) return false;
    showSelectOptions(false);
    dimensionOptions.hidden = false;
    dimensionButton.setAttribute('aria-expanded', 'true');
    return true;
  }
  function showSelectOptions(open) {
    if (!open) clearTimeout(selectHold);
    selectOptions.hidden = !open;
    selectButton.setAttribute('aria-expanded', String(open));
  }
  function switchTool(next) {
    if (gesture || !canSwitch()) return;
    closeDimensionOptions();
    showSelectOptions(false);
    mode = next;
    dimensions.setMode(dimensionModes[mode] ?? null);
    sync();
    onRedraw();
  }
  function openSelectOptions() {
    if (gesture || !canSwitch()) return false;
    closeDimensionOptions();
    showSelectOptions(true);
    return true;
  }
  selectButton.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    selectOpenedOnHold = false;
    clearTimeout(selectHold);
    selectHold = setTimeout(() => { selectOpenedOnHold = openSelectOptions(); }, 450);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    selectButton.addEventListener(type, () => clearTimeout(selectHold));
  }
  selectButton.addEventListener('contextmenu', event => event.preventDefault());
  selectButton.addEventListener('click', event => {
    if (selectOpenedOnHold && event.detail) {
      selectOpenedOnHold = false;
      return;
    }
    switchTool('select');
  });
  selectButton.addEventListener('keydown', event => {
    if ((event.key === 'ArrowDown' || event.key === 'ArrowRight') && openSelectOptions()) {
      event.preventDefault();
      selectPartButton.focus();
    }
  });
  selectPartButton.addEventListener('click', () => {
    switchTool('select-part');
    selectButton.focus();
  });
  moveButton.addEventListener('click',()=>switchTool('move'));
  scaleButton.addEventListener('click',()=>switchTool('scale'));
  const snapping = Object.fromEntries(Object.entries(snapButtons).map(([kind, button]) =>
    [kind, button.getAttribute('aria-pressed') === 'true']));
  for (const [kind, button] of Object.entries(snapButtons)) {
    button.addEventListener('click', () => {
      if (gesture || !canSwitch()) return;
      snapping[kind] = !snapping[kind];
      button.setAttribute('aria-pressed', String(snapping[kind]));
    });
  }
  dimensionButton.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    openedOnHold = false;
    clearTimeout(dimensionHold);
    dimensionHold = setTimeout(() => { openedOnHold = openDimensionOptions(); }, 450);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    dimensionButton.addEventListener(type, () => clearTimeout(dimensionHold));
  }
  dimensionButton.addEventListener('contextmenu', event => event.preventDefault());
  dimensionButton.addEventListener('click', event => {
    if (openedOnHold && event.detail) {
      openedOnHold = false;
      return;
    }
    switchTool(mode === 'dimension' ? 'select' : 'dimension');
  });
  dimensionButton.addEventListener('keydown', event => {
    if ((event.key === 'ArrowDown' || event.key === 'ArrowRight') && openDimensionOptions()) {
      event.preventDefault();
      freeDimensionButton.focus();
    }
  });
  for (const [button, tool] of subtools) {
    button.addEventListener('click', () => {
      switchTool(tool);
      dimensionButton.focus();
    });
  }
  document.addEventListener('pointerdown', event => {
    if (!dimensionButton.contains(event.target) && !dimensionOptions.contains(event.target)) closeDimensionOptions();
    if (!selectButton.contains(event.target) && !selectOptions.contains(event.target)) showSelectOptions(false);
  });
  rotateButton.addEventListener('click',()=>switchTool('rotate'));
  window.addEventListener('keydown',event=>{
    snap(event.shiftKey);
    if (event.key === 'Alt' && gesture?.lastPointer) move(gesture.lastPointer, true);
    if (event.key==='Escape' && gesture) { finish(true); return; }
    if (event.key === 'Escape' && !selectOptions.hidden) {
      event.preventDefault();
      showSelectOptions(false);
      selectButton.focus();
      return;
    }
    if (event.key === 'Escape' && !dimensionOptions.hidden) {
      event.preventDefault();
      closeDimensionOptions();
      dimensionButton.focus();
      return;
    }
    if (event.ctrlKey||event.metaKey||event.altKey||event.shiftKey
      || event.target?.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if(event.key==='Escape' && measuring() && canSwitch()) {
      if (!dimensions.cancel()) switchTool('select');
      return;
    }
    const next={v:'select',i:'select-part',g:'move',r:'rotate',s:'scale',d:'dimension'}[event.key.toLowerCase()];
    if(next) switchTool(next);
  });
  window.addEventListener('keyup',event=>{
    snap(event.shiftKey);
    if (event.key === 'Alt' && gesture?.lastPointer) move(gesture.lastPointer, false);
  });
  window.addEventListener('blur',()=>{closeDimensionOptions();showSelectOptions(false);snap(false);finish();});
  function saveTransform() {
    if (selected.members) {
      const position = selected.group.position.clone();
      if (!selected.apply()) {
        const { position: p, rotation: q } = selected.data;
        selected.group.position.set(p.x, p.y, p.z);
        selected.group.quaternion.set(q.x, q.y, q.z, q.w);
        selected.group.updateMatrixWorld(true);
      }
      if (!selected.group.position.equals(position)) target = null;
    } else {
      writeItemPose(selected);
    }
    refreshFields(); update(); onChange();
  }
  panel.addEventListener('input', () => {
    for (const field of displacement) field.setCustomValidity('');
  });
  panel.addEventListener('submit',event=>{
    event.preventDefault();
    if (!selected || !visible(selected) || gesture || !canSwitch() || mode==='select' || measuring()) return;
    const delta = displacement.map(field => readLength(field));
    const values = angles.map(field => field.valueAsNumber);
    if (![...delta, ...values].every(Number.isFinite)) return;
    const position = selected.group.position.clone().add(new THREE.Vector3(...delta));
    if (!validScenePosition(position)) {
      const axis = axes.findIndex(a => position[a] < (a === 'y' ? 0 : -scenePositionLimit) || position[a] > scenePositionLimit);
      displacement[axis].setCustomValidity('Przesunięcie wykracza poza zakres położenia w projekcie.');
      displacement[axis].reportValidity();
      return;
    }
    selected.group.position.copy(position);
    const changed = i => angles[i].value !== baseline[i];
    if (axes.some((_,i)=>changed(i))) {
      const e=new THREE.Euler().setFromQuaternion(selected.group.quaternion,'XYZ');
      axes.forEach((a,i)=>{if(changed(i)) e[a]=THREE.MathUtils.degToRad(values[i]);});
      selected.group.quaternion.setFromEuler(e).normalize();
    }
    saveTransform();
  });
  transform.addEventListener('objectChange', () => {
    if (!selected || gesture?.kind !== 'rotate') return;
    if (selected.members) selected.group.position.copy(gesture.position);
    saveTransform();
  });
  function acquire(event,kind,extra={}) {
    const members = selected.members?.map(item => ({
      item, position: item.group.position.clone(), quaternion: item.group.quaternion.clone()
    }));
    gesture={kind,id:event.pointerId,position:selected.group.position.clone(),quaternion:selected.group.quaternion.clone(),members,...extra};
    controls.enabled=false;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  }
  function pickHandle(event) {
    if (!visible(selected) || gesture) return false;
    if (mode==='rotate') {
      snap(event.shiftKey);
      helper.updateMatrixWorld(true);
      transform.pointerHover(pointer(event));
      if (!transform.axis) return false;
      helper.updateMatrixWorld(true);
      acquire(event,'rotate');
      transform.pointerDown(pointer(event));
      if (!transform.dragging) {finish();return false;}
      return true;
    }
    if (mode!=='move' && (mode!=='scale' || !modelable(selected))) return false;
    camera.updateMatrixWorld(true);
    const rect=canvas.getBoundingClientRect(), mouse=[event.clientX-rect.left,event.clientY-rect.top];
    const handles = mode==='scale' ? scaleCorners() : cornersOf(selected);
    const hits=handles.map((v,i)=>({v,i,p:project(v)})).filter(o=>o.p)
      .map(o=>({...o,d:Math.hypot(o.p[0]-mouse[0],o.p[1]-mouse[1])})).filter(o=>o.d<=12)
      .sort((a,b)=>a.d-b.d||a.v.distanceToSquared(camera.position)-b.v.distanceToSquared(camera.position));
    if (!hits.length) return false;
    const anchor=hits[0].v;
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()),anchor);
    raycaster.setFromCamera(pointer(event),camera);
    const start=raycaster.ray.intersectPlane(plane,new THREE.Vector3());
    if(!start) return false;
    const corners=[],edges=[];
    if (snapping.corners || snapping.edges) {
      for (const item of getItems()) {
        if (item === selected || selected.members?.includes(item) || !visible(item)) continue;
        item.group.updateWorldMatrix(true, true);
        if (snapping.corners) corners.push(...cornersOf(item).map(point => point.toArray()));
        if (snapping.edges) {
          item.group.traverseVisible(mesh => {
            if (!mesh.isMesh) return;
            const { points: localPoints, pairs } = outline(mesh.geometry, true);
            const worldPoints = localPoints.map(point => point.clone().applyMatrix4(mesh.matrixWorld).toArray());
            for (let i = 0; i < pairs.length; i += 2) edges.push([worldPoints[pairs[i]], worldPoints[pairs[i + 1]]]);
          });
        }
      }
    }
    const surfaces = snapping.surfaces && roomSnapSurfaces((selected.members ?? [selected]).map(item => item.group), getRoom());
    if (mode === 'scale') {
      const bounds = localModelBounds(selected), matrix = selected.group.matrixWorld.clone();
      const inverse = matrix.clone().invert();
      const fixed = handles[hits[0].i ^ 7].clone().applyMatrix4(inverse);
      const dragged = anchor.clone().applyMatrix4(inverse);
      acquire(event,'scale',{anchor,plane,start,corners,edges,bounds,matrix,inverse,fixed,dragged,
        scale:selected.group.scale.clone(), factors:[1,1,1], delta:new THREE.Vector3()});
    } else acquire(event,'move',{anchor,plane,start,corners,edges,surfaces});
    return true;
  }
  function move(event, suppressSnap = event.altKey) {
    if (!gesture) {
      if (mode==='rotate'&&transform.enabled) {helper.updateMatrixWorld(true);transform.pointerHover(pointer(event));}
      return false;
    }
    if(event.pointerId!==gesture.id) return false;
    if(gesture.kind==='rotate') {snap(event.shiftKey);transform.pointerMove({...pointer(event),button:-1});return true;}
    gesture.lastPointer = event;
    raycaster.setFromCamera(pointer(event),camera);
    const hit=raycaster.ray.intersectPlane(gesture.plane,new THREE.Vector3());
    if(!hit) return true;
    const offset = hit.sub(gesture.start);
    const raw = gesture.anchor.clone().add(offset);
    if (gesture.kind === 'scale') {
      const g = gesture, root = selected.group;
      const projected = !suppressSnap && project(raw);
      const result = projected && nearestSnap(raw.toArray(), g.corners, g.edges, 15,
        p => project(new THREE.Vector3(...p)), projected, 14,
        ([x,y,z]) => new THREE.Vector3(x*2/canvas.clientWidth-1,1-y*2/canvas.clientHeight,z).unproject(camera).toArray());
      target = result ? new THREE.Vector3(...result.point) : null;
      const factorsAt = destination => {
        const local = destination.clone().applyMatrix4(g.inverse).sub(g.fixed);
        const diagonal = g.dragged.clone().sub(g.fixed);
        if (event.shiftKey) {
          const factor = Math.max(.001, local.dot(diagonal)/diagonal.lengthSq());
          return axes.map(() => factor);
        }
        return axes.map(a => Math.abs(diagonal[a]) < 1e-8 ? 1 : Math.max(.001,local[a]/diagonal[a]));
      };
      const preview = factors => {
        g.factors = factors;
        root.scale.copy(g.scale).multiply(new THREE.Vector3(...factors));
        const shift = g.fixed.clone().multiply(g.scale.clone().sub(root.scale)).applyQuaternion(g.quaternion);
        root.position.copy(g.position).add(shift);
        g.delta.copy(shift);
        root.updateWorldMatrix(true,true);
      };
      preview(factorsAt(target ?? raw));
      if (projected && !target && snapping.surfaces) {
        const surfaces = roomSnapSurfaces([root],getRoom());
        const correction = snapToRoom(surfaces,new THREE.Vector3(), shift => {
          const p = project(raw.clone().add(shift));
          return shift.length() <= 15 && p && Math.hypot(p[0]-projected[0],p[1]-projected[1]) <= 14;
        });
        if (correction) {
          const corner = g.dragged.clone().applyMatrix4(root.matrixWorld).add(correction);
          preview(factorsAt(corner));
          target = corner;
        }
      }
      const sizes = g.bounds.getSize(new THREE.Vector3()).toArray().map((v,i)=>v*g.factors[i]);
      scaleHint.textContent = 'XYZ: '+formatSize(sizes)+' · '+g.factors.map(v=>(v*100).toFixed(1)+'%').join(' / ');
      update(); onRedraw(); return true;
    }
    const projected = !suppressSnap && project(raw);
    // Screen tolerance plus a world-space limit avoids snapping to distant objects behind the cursor.
    const tolerance = 15, pixels = 14;
    const result = projected && nearestSnap(raw.toArray(), gesture.corners, gesture.edges, tolerance,
      p => project(new THREE.Vector3(...p)), projected, pixels,
      ([x, y, depth]) => new THREE.Vector3(x * 2 / canvas.clientWidth - 1,
        1 - y * 2 / canvas.clientHeight, depth).unproject(camera).toArray());
    target = result ? new THREE.Vector3(...result.point) : null;
    if (projected && !target) {
      const correction = snapToRoom(gesture.surfaces, offset, shift => {
        if (shift.lengthSq() > tolerance ** 2) return false;
        const screen = project(raw.clone().add(shift));
        return screen && Math.hypot(screen[0] - projected[0], screen[1] - projected[1]) <= pixels;
      });
      if (correction) target = raw.clone().add(correction);
    }
    const destination=target??raw;
    const p=gesture.position.clone().add(destination.clone().sub(gesture.anchor));
    const clamped=new THREE.Vector3(THREE.MathUtils.clamp(p.x,-scenePositionLimit,scenePositionLimit),
      THREE.MathUtils.clamp(p.y,0,scenePositionLimit),THREE.MathUtils.clamp(p.z,-scenePositionLimit,scenePositionLimit));
    if(!clamped.equals(p)) target=null;
    selected.group.position.copy(clamped);
    saveTransform();return true;
  }
  function finish(cancel=false) {
    if(!gesture) return;
    const old=gesture; gesture=null; target=null;
    if(old.kind==='rotate') transform.pointerUp(null);
    if (old.kind === 'scale' && selected) {
      const item = selected;
      item.group.scale.copy(old.scale);
      item.group.position.copy(old.position);
      item.group.updateWorldMatrix(true,true);
      controls.enabled=true;
      canvas.classList.remove('dragging');
      if(canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
      if (!cancel && old.factors.some(f => Math.abs(f-1)>1e-8)) {
        try { onScale(item,old.factors,old.delta); }
        catch (error) { window.alert(error.message); }
      }
      sync(); onChange(); return;
    }
    if (cancel && selected) {
      selected.group.position.copy(old.position);
      selected.group.quaternion.copy(old.quaternion);
      for (const { item, position, quaternion } of old.members ?? []) {
        item.group.position.copy(position);
        item.group.quaternion.copy(quaternion);
        writeItemPose(item);
      }
      writeItemPose(selected);
      refreshFields();
    }
    controls.enabled=true;
    onChange();
    canvas.classList.remove('dragging');
    if(canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
    update();
  }
  transform.addEventListener('change', onRedraw);
  sync();
  return {
    useView(view) {
      if (gesture) return;
      camera = view.camera;
      canvas = view.canvas;
      controls = view.controls;
      transform.camera = camera;
      transform.domElement = canvas;
      canvas.parentElement.append(layer);
      update();
    },
    get active(){return !selecting();}, get dragging(){return Boolean(gesture);},
    get scaling(){return mode==='scale';},
    get individualSelection(){return mode==='select-part';},
    select(item) {
      if (gesture) return;
      if (selected !== item) {
        if (selected?.members) selected.group.removeFromParent();
        if (item?.members) scene.add(item.group);
        selected = item;
      }
      sync();
    },
    pickHandle, move, update, refreshFields, finish,
    finishPointer(event){if(gesture?.id!==event.pointerId)return false;finish();return true;}
  };
}
