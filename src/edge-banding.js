import * as THREE from 'three';
import { bandingFor, edgeForNormal, edgeNames, lockedBanding, subtractConvex } from './edge-banding-data.mjs';
import { visibleInScene } from './scene-nodes.js';

const CONTACT = 0.01; // cm: 0.1 mm, not a camera-dependent occlusion test
function boardsOf(item) {
  const boards=[];
  item.group.updateMatrixWorld(true);
  item.group.traverse(mesh => {
    if (mesh.isMesh && mesh.userData.board) boards.push({ mesh, item, ...mesh.userData.board });
  });
  return boards;
}
function faces(board) {
  const {mesh}=board, g=mesh.geometry, p=g.attributes.position, index=g.index;
  const out=[];
  const get=i=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i):i);
  for(let i=0;i<(index?.count??p.count);i+=3) {
    const a=get(i), b=get(i+1), c=get(i+2);
    const localNormal=b.clone().sub(a).cross(c.clone().sub(a));
    if(localNormal.lengthSq()<1e-14) continue;
    localNormal.normalize();
    const edge=edgeForNormal(localNormal,board.axis);
    const pts=[a,b,c].map(v=>v.applyMatrix4(mesh.matrixWorld));
    const normal=pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize();
    out.push({pts,normal,edge,box:new THREE.Box3().setFromPoints(pts)});
  }
  return out;
}
function uncovered(face, others) {
  const [origin,b,c]=face.pts, n=face.normal;
  const u=b.clone().sub(origin).normalize(), v=n.clone().cross(u);
  const project=p=>{const d=p.clone().sub(origin);return [d.dot(u),d.dot(v)];};
  let pieces=[face.pts.map(project)];
  const near=face.box.clone().expandByScalar(CONTACT);
  for(const other of others) {
    if(!near.intersectsBox(other.box)||n.dot(other.normal)>-0.99999) continue;
    if(other.pts.some(p=>Math.abs(p.clone().sub(origin).dot(n))>CONTACT)) continue;
    const clip=other.pts.map(project);
    pieces=pieces.flatMap(poly=>subtractConvex(poly,clip));
    if(!pieces.length) break;
  }
  return pieces.map(poly=>poly.map(([x,y])=>origin.clone().addScaledVector(u,x).addScaledVector(v,y)));
}

export function setupEdgeBanding({scene, items, panel, onChange}) {
  const overlay=new THREE.Group(); scene.add(overlay);
  const material=new THREE.ShaderMaterial({
    side:THREE.FrontSide, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
    vertexShader:`varying vec2 vEdge; void main(){vEdge=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`varying vec2 vEdge; void main(){float stripe=step(0.45,fract((vEdge.x+vEdge.y)*2.0));gl_FragColor=vec4(mix(vec3(0.38,0.015,0.28),vec3(1.,0.,0.78),stripe),1.);}`
  });
  overlay.visible=false;
  let enabled=false, signature='', lastUpdate=0, selected=null, selection=null, records=[];
  const picker=panel.querySelector('select'), boxes=[...panel.querySelectorAll('input[type=checkbox]')];
  const labels=panel.querySelectorAll('[data-edge-label]');
  function clear(){for(const mesh of [...overlay.children]){overlay.remove(mesh);mesh.geometry.dispose();}}
  function update(force=false) {
    if(!enabled)return;
    const now=performance.now(); if(!force&&now-lastUpdate<100)return;
    lastUpdate=now;
    const all=items().flatMap(boardsOf);
    const next=JSON.stringify(all.map(b=>[b.mesh.uuid,b.mesh.matrixWorld.elements,visibleInScene(b.mesh),bandingFor(b.item.data,b.key)]));
    if(!force&&next===signature)return;
    signature=next;clear();
    for(const board of all){board.faces=faces(board);board.box=new THREE.Box3().setFromObject(board.mesh);}
    for(const board of all){
      if(!visibleInScene(board.mesh))continue;
      const flags=bandingFor(board.item.data,board.key);
      if(edgeNames.every(edge=>flags[edge]))continue;
      const near=board.box.clone().expandByScalar(CONTACT);
      // Hidden boards still physically exist and cover contacting edges.
      const others=all.filter(b=>b!==board&&near.intersectsBox(b.box)).flatMap(b=>b.faces);
      const positions=[],uvs=[];
      const inverse=board.mesh.matrixWorld.clone().invert();
      const axes=board.axis==='x'?['y','z']:board.axis==='z'?['x','y']:['x','z'];
      for(const face of board.faces){
        if(!face.edge||flags[face.edge])continue;
        for(const poly of uncovered(face,others)){
          for(let i=1;i+1<poly.length;i++) for(const vertex of [poly[0],poly[i],poly[i+1]]){
            positions.push(vertex.x,vertex.y,vertex.z);
            const local=vertex.clone().applyMatrix4(inverse);
            const along=['left','right'].includes(face.edge)?axes[1]:axes[0];
            uvs.push(local[along],local[board.axis]);
          }
        }
      }
      if(!positions.length)continue;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
      const mesh=new THREE.Mesh(geo,material);mesh.renderOrder=2;overlay.add(mesh);
    }
    return true;
  }
  function refreshFields(){
    const record=records.find(b=>b.key===picker.value);
    if(!record)return;
    const flags=bandingFor(selected.data,record.key);
    const names=record.axis==='x'?['Lewo (dół)','Prawo (góra)','Przód','Tył']:
      record.axis==='z'?['Lewo','Prawo','Przód (góra)','Tył (dół)']:['Lewo','Prawo','Przód','Tył'];
    boxes.forEach((box,i)=>{
      const edge=edgeNames[i];
      box.checked=flags[edge];
      box.disabled=lockedBanding(selected.data,record.key,edge);
      box.title=box.disabled?'Ta krawędź blatu jest zawsze oklejona.':'';
      labels[i].textContent=names[i];
    });
  }
  picker.addEventListener('change',refreshFields);
  for(const box of boxes)box.addEventListener('change',()=>{
    if(!selected||!records.some(b=>b.key===picker.value))return;
    selected.data.edgeBanding={...selected.data.edgeBanding,[picker.value]:Object.fromEntries(boxes.map((b,i)=>[edgeNames[i],b.checked]))};
    onChange();update(true);
  });
  return {
    select(item,object){
      const previous=selected===item&&selection===object?picker.value:null;
      selected=item;selection=object;
      const all=item?boardsOf(item):[];
      records=[...new Map(all.map(b=>[b.key,b])).values()];
      panel.classList.toggle('hidden',!records.length);
      picker.replaceChildren(...records.map(b=>new Option(b.mesh.name+' · '+b.key,b.key)));
      const key=previous??all.find(b=>{for(let node=b.mesh;node;node=node.parent)if(node===object)return true;return false;})?.key;
      if(records.some(b=>b.key===key))picker.value=key;
      refreshFields();
    },
    setEnabled(value){enabled=Boolean(value);overlay.visible=enabled;if(enabled)update(true);else{clear();signature='';}},
    update
  };
}
