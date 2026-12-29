import { displayLength, readLength } from './display-units.js';
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { validScenePosition, scenePositionLimit } from './scene-object-data.mjs';
import { nearestSnap } from './corner-snap.mjs';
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

export function setupRotationTool({ scene, camera, canvas, controls, selectButton, moveButton, rotateButton, dimensionButton, dimensions,
  hint, moveHint, panel, layer, getItems, canSwitch, onChange, onRedraw }) {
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
  const fields = [...panel.querySelectorAll('input')];
  const rotationLabel = panel.querySelector('[data-rotation-label]');
  const markers = Array.from({length:8},()=>{
    const marker = document.createElement('span');
    marker.className = 'corner-handle'; layer.append(marker); return marker;
  });
  const targetMarker = document.createElement('span');
  targetMarker.className = 'snap-target'; layer.append(targetMarker);
  let mode = 'select', selected = null, gesture = null, target = null, baseline = [];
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
    return [(p.x+1)*canvas.clientWidth/2,(1-p.y)*canvas.clientHeight/2];
  }
  function showMarker(marker, p) {
    marker.hidden = !p;
    if (p) marker.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-50%)`;
  }
  function update() {
    camera.updateMatrixWorld(true);
    const points = mode === 'move' && visible(selected) ? cornersOf(selected) : [];
    markers.forEach((marker,i)=>showMarker(marker,points[i] ? project(points[i]) : null));
    showMarker(targetMarker,target ? project(target) : null);
  }
  function refreshFields() {
    if (!selected) return;
    const e = new THREE.Euler().setFromQuaternion(selected.group.quaternion,'XYZ');
    const values = [...axes.map(a=>selected.data.position[a]),...axes.map(a=>THREE.MathUtils.radToDeg(e[a]))];
    baseline = values.map((value, i) => String(i < 3 ? displayLength(value) : Number(value.toFixed(5))));
    fields.forEach((field,i)=>field.value=baseline[i]);
  }
  function sync() {
    const available = visible(selected);
    if (mode === 'rotate' && available) {
      if (transform.object !== selected.group) transform.attach(selected.group);
      transform.enabled = true;
    } else { transform.detach(); transform.enabled = false; }
    for (const [button,value] of [[selectButton,'select'],[moveButton,'move'],[rotateButton,'rotate'],[dimensionButton,'dimension']])
      button.setAttribute('aria-pressed',String(mode===value));
    hint.classList.toggle('hidden',mode!=='rotate');
    moveHint.classList.toggle('hidden',mode!=='move');
    panel.classList.toggle('hidden',mode==='select'||mode==='dimension'||!available);
    rotationLabel.textContent = selected?.members ? 'Obrót względem wyboru XYZ (°)' : 'Obrót XYZ (°)';
    if (available) refreshFields();
    update();
  }
  function switchTool(next) { if (!gesture && canSwitch()) { mode=next; dimensions.setActive(next==='dimension'); sync(); onRedraw(); } }
  selectButton.addEventListener('click',()=>switchTool('select'));
  moveButton.addEventListener('click',()=>switchTool('move'));
  dimensionButton.addEventListener('click',()=>switchTool(mode==='dimension'?'select':'dimension'));
  rotateButton.addEventListener('click',()=>switchTool('rotate'));
  window.addEventListener('keydown',event=>{
    snap(event.shiftKey);
    if (event.key==='Escape' && gesture) { finish(true); return; }
    if (event.ctrlKey||event.metaKey||event.altKey||event.shiftKey
      || event.target?.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    if(event.key==='Escape' && mode==='dimension' && canSwitch()) {
      if (!dimensions.cancel()) switchTool('select');
      return;
    }
    const next={v:'select',g:'move',r:'rotate',d:'dimension'}[event.key.toLowerCase()];
    if(next) switchTool(next);
  });
  window.addEventListener('keyup',event=>snap(event.shiftKey));
  window.addEventListener('blur',()=>{snap(false);finish();});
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
  panel.addEventListener('submit',event=>{
    event.preventDefault();
    if (!selected || !visible(selected) || gesture || !canSwitch() || mode==='select' || mode==='dimension') return;
    const values=fields.map((field, i)=>i < 3 ? readLength(field) : field.valueAsNumber);
    const p=Object.fromEntries(axes.map((a,i)=>[a,values[i]]));
    if (!values.every(Number.isFinite)||!validScenePosition(p)) return;
    const changed=i=>fields[i].value!==baseline[i];
    if (axes.some((_,i)=>changed(i))) {
      axes.forEach((a,i)=>{if(changed(i)) selected.group.position[a]=values[i];});
    }
    if (axes.some((_,i)=>changed(i+3))) {
      const e=new THREE.Euler().setFromQuaternion(selected.group.quaternion,'XYZ');
      axes.forEach((a,i)=>{if(changed(i+3)) e[a]=THREE.MathUtils.degToRad(values[i+3]);});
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
    gesture={kind,id:event.pointerId,position:selected.group.position.clone(),quaternion:selected.group.quaternion.clone(),...extra};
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
    if (mode!=='move') return false;
    camera.updateMatrixWorld(true);
    const rect=canvas.getBoundingClientRect(), mouse=[event.clientX-rect.left,event.clientY-rect.top];
    const hits=cornersOf(selected).map(v=>({v,p:project(v)})).filter(o=>o.p)
      .map(o=>({...o,d:Math.hypot(o.p[0]-mouse[0],o.p[1]-mouse[1])})).filter(o=>o.d<=12)
      .sort((a,b)=>a.d-b.d||a.v.distanceToSquared(camera.position)-b.v.distanceToSquared(camera.position));
    if (!hits.length) return false;
    const anchor=hits[0].v;
    const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()),anchor);
    raycaster.setFromCamera(pointer(event),camera);
    const start=raycaster.ray.intersectPlane(plane,new THREE.Vector3());
    if(!start) return false;
    const corners=[],edges=[];
    for(const item of getItems()) {
      if(item===selected||selected.members?.includes(item)||!visible(item)) continue;
      const pts=cornersOf(item).map(v=>v.toArray()); corners.push(...pts);
      for(let i=0;i<8;i++) for(const bit of [1,2,4]) if(!(i&bit)) edges.push([pts[i],pts[i|bit]]);
    }
    acquire(event,'move',{anchor,plane,start,corners,edges});
    return true;
  }
  function move(event) {
    if (!gesture) {
      if (mode==='rotate'&&transform.enabled) {helper.updateMatrixWorld(true);transform.pointerHover(pointer(event));}
      return false;
    }
    if(event.pointerId!==gesture.id) return false;
    if(gesture.kind==='rotate') {snap(event.shiftKey);transform.pointerMove({...pointer(event),button:-1});return true;}
    raycaster.setFromCamera(pointer(event),camera);
    const hit=raycaster.ray.intersectPlane(gesture.plane,new THREE.Vector3());
    if(!hit) return true;
    const raw=gesture.anchor.clone().add(hit.sub(gesture.start));
    const projected=project(raw);
    // Screen tolerance plus a world-space limit avoids snapping to distant objects behind the cursor.
    const result=!event.altKey&&projected ? nearestSnap(raw.toArray(),gesture.corners,gesture.edges,15,
      p=>project(new THREE.Vector3(...p)),projected) : null;
    target=result ? new THREE.Vector3(...result.point) : null;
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
    if(cancel&&selected) {selected.group.position.copy(old.position);selected.group.quaternion.copy(old.quaternion);saveTransform();}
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
    get active(){return mode!=='select';}, get dragging(){return Boolean(gesture);},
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
