import { cornerSystemFit } from './corner-system.mjs';
import { buildMagicCorner } from './magic-corner-models.mjs';
import { magicCornerPreviewFit } from './magic-corner-preview.mjs';

// Visual only: no CAD surfaces, no drill coordinates, no motion model.
export function buildCornerSystem(THREE,group,fit) {
  if(fit.model.magicCorner)return buildMagicCorner(THREE,group,fit);
  const {model,polygon,axisX,axisZ,bottom,upper,body}=fit;
  const floor=new THREE.MeshStandardMaterial({color:model.family==='Trigon'?0x494d50:0xe9e9e5,roughness:.7});
  const metal=new THREE.MeshStandardMaterial({color:0x92999e,metalness:.65,roughness:.35});
  const rim=model.family==='Trigon'?floor:metal;
  function mesh(geometry,material,x,y,z){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;}
  const shape=new THREE.Shape(polygon.map(([x,z])=>new THREE.Vector2(x,-z)));
  for(const y of [bottom,upper]){
    const g=new THREE.ExtrudeGeometry(shape,{depth:1.2,bevelEnabled:false});g.rotateX(-Math.PI/2);
    mesh(g,floor,0,y,0);
    // Straight-edged polyline rim avoids spline overshoot beyond checked polygon.
    for(let i=0;i<polygon.length;i++){
      const [x,z]=polygon[i],[nx,nz]=polygon[(i+1)%polygon.length];
      const length=Math.hypot(nx-x,nz-z);if(length<1e-6)continue;
      const rimHeight=model.family==='Trigon'?2.4:.6;
      const rail=mesh(new THREE.BoxGeometry(length,rimHeight,.35),rim,(x+nx)/2,y+(model.family==='Trigon'?1.2+rimHeight/2:2.7),(z+nz)/2);
      rail.rotation.y=-Math.atan2(nz-z,nx-x);
    }
  }
  const shaftHeight=body.top-body.bottom;
  mesh(new THREE.CylinderGeometry(.8,.8,shaftHeight,12),metal,axisX,body.bottom+shaftHeight/2,axisZ);
  return group;
}

// Standalone library thumbnails are schematic reference cabinets, not scaled
// models extracted from a real product. Cabinet insertion builds at actual pose.
export function cornerPreviewFit(model) {
  if(model.magicCorner)return magicCornerPreviewFit(model);
  const right=model.side==='right';
  const referenceWidth=Math.max(model.minWidth,(model.minOuterWidth??model.referenceOuterWidth)-38);
  const left=-referenceWidth/20, r=-left;
  const body={left,right:r,bottom:0,top:72,rear:-26,front:26};
  const doorWidth=model.door/10;
  const edge=right?r-doorWidth+1.8:left+doorWidth-1.8;
  const door={id:'door',type:'front',opening:right?'left':'right',hinge:{kind:'parallel',angle:110,intrusion:1},left:right?edge:left-1.8,right:right?r+1.8:edge,bottom:0,top:72};
  const blind={id:'blind',type:'front',opening:'fixed',left:right?left-1.8:edge+.2,right:right?edge-.2:r+1.8,bottom:0,top:72};
  const bounds={...body};
  Object.defineProperty(bounds,'cornerContext',{value:{body,fronts:[door,blind],post:null,outerWidth:r-left+3.8,bodyDepth:56,sideThickness:[1.9,1.9],frontInset:false,upperSupports:[{rear:-26,front:26}],lowerSupports:[{rear:-26,front:26}]}});
  return cornerSystemFit({type:'cornerSystem',modelId:model.id,upperShelfHeight:'auto'},bounds);
}

export function buildCornerPreview(THREE,group,model) {
  const fit=cornerPreviewFit(model);
  if(!fit.error)return buildCornerSystem(THREE,group,fit);
  // Use same silhouette generator with a documented-size reference opening;
  // this branch must not silently produce a misleading thumbnail.
  throw new Error(model.name+': '+fit.error);
}
