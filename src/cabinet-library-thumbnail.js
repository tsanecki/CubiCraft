import * as THREE from 'three';
import { createCabinet, disposeCabinet } from './cabinet.js';
import { cabinetLibraryRecord, cabinetThumbnailSize } from './cabinet-library-data.mjs';
import { applyFittedCuts } from './furniture-fitting.js';
import { restoreMaterials } from './material-assignments.js';
import { applyHiddenSceneParts, removeSceneParts } from './scene-nodes.js';
import { fitCamera } from './view-cameras.mjs';
import { drawColors } from './view-materials.js';
import { libraryRecord, previewFinish, viewFinish } from './view-library.js';

// Render a disposable parametric copy, never reparent or modify a live object.
// Hidden/removed parts, machining, built-ins and retained material IDs follow
// the same restoration path as ordinary project insertion.
export function createCabinetThumbnailRenderer() {
  const {width,height}=cabinetThumbnailSize;
  const renderer=new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(width,height,false);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x263244);
  scene.add(new THREE.HemisphereLight(0xe4efff,0x796f65,2));
  const key=new THREE.DirectionalLight(0xfff4e3,2);
  key.position.set(1,3,2);scene.add(key);
  const camera=new THREE.PerspectiveCamera(42,width/height,.01,100000);
  const target=new THREE.Vector3();
  return (record,finishes)=>{
    const {displayName,materials,removedParts,fittedCuts,...data}=cabinetLibraryRecord(record,record.displayName||'Szafka');
    const item=createCabinet(data);
    try {
      applyHiddenSceneParts(item.group,data.hiddenParts);
      removeSceneParts(item.group,removedParts);
      if(fittedCuts?.length) applyFittedCuts(item,fittedCuts);
      restoreMaterials(item.group,materials);
      scene.add(item.group);scene.updateMatrixWorld(true);
      const bounds=new THREE.Box3();
      item.group.traverseVisible(mesh=>{
        if(!mesh.isMesh||!mesh.geometry?.getAttribute('position')?.count) return;
        if(!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        bounds.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
      });
      if(bounds.isEmpty()) throw new Error('Szafka nie ma widocznej geometrii.');
      fitCamera(camera,target,bounds,width/height);
      const radius=bounds.getBoundingSphere(new THREE.Sphere()).radius;
      const distance=camera.position.distanceTo(target);
      camera.near=Math.max(.001,distance-radius*1.25);
      camera.far=distance+radius*1.25;camera.updateProjectionMatrix();
      const solid=(_slot,id)=>finishes.get(id)??null;
      try {
        // Reuse already loaded texture maps when available. Do not wait for
        // catalogue image downloads just to finish a library save.
        drawColors(renderer,scene,camera,(_slot,id)=>{
          const finish=viewFinish(null,id,true);
          return finish?.map?finish:solid(null,id);
        },false);
      } catch {
        // Some imported meshes have no texture coordinates. Their geometry
        // and material colors can still be rendered in the thumbnail.
        drawColors(renderer,scene,camera,solid,false);
      }
      return renderer.domElement.toDataURL('image/png');
    } finally {disposeCabinet(item);}
  };
}

// Only explicit assignments are rendered (loaded textures or solid material
// previews, no global view defaults). Fetch missing colors if necessary.
export function setupCabinetThumbnails(api) {
  const recent=new Map(),pending=new Map();
  let draw,queue=Promise.resolve(),fallbackFinishes;
  window.addEventListener('cubi-records',()=>{fallbackFinishes=undefined;});
  async function finishes(record) {
    const result=new Map();
    for(const id of new Set(Object.values(record.materials??{}))) {
      const material=libraryRecord(id);
      if(material) {result.set(id,previewFinish(material,null));continue;}
      // Cache only small color/optics records, never all texture images.
      fallbackFinishes??=Promise.resolve().then(()=>api.listMaterials())
        .then(items=>new Map((items??[]).map(item=>[item.id,previewFinish(item,null)])))
        .catch(()=>{fallbackFinishes=undefined;return new Map();});
      const finish=(await fallbackFinishes).get(id);
      if(finish) result.set(id,finish);
    }
    return result;
  }
  function remember(id,image) {
    recent.delete(id);recent.set(id,image);
    if(recent.size>64) recent.delete(recent.keys().next().value);
    return image;
  }
  async function load(entry,record) {
    const cached=await api.readCabinetLibraryThumbnail(entry.id).catch(()=>null);
    if(cached) return cached;
    // Serialize WebGL work; old entries are regenerated only when requested.
    const job=queue.then(async()=>{
      const source=record??await api.readCabinetLibrary(entry.id);
      if(!source) throw new Error('Nie można odczytać szafki.');
      const colors=await finishes(source);
      await new Promise(resolve=>requestAnimationFrame(resolve));
      draw??=createCabinetThumbnailRenderer();
      const image=draw(source,colors);
      if(!image.startsWith('data:image/png;base64,')) throw new Error('Nie udało się utworzyć miniatury szafki.');
      if(!await api.saveCabinetLibraryThumbnail(entry.id,image)) throw new Error('Nie zapisano miniatury szafki.');
      return image;
    });
    queue=job.catch(()=>{});
    return job;
  }
  return {
    get(entry,record) {
      const cached=recent.get(entry.id);
      if(cached) return Promise.resolve(remember(entry.id,cached));
      if(!pending.has(entry.id)) pending.set(entry.id,load(entry,record)
        .then(image=>remember(entry.id,image)).finally(()=>pending.delete(entry.id)));
      return pending.get(entry.id);
    },
    forget(id) {recent.delete(id);}
  };
}
