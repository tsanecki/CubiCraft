import * as THREE from 'three';

// Catalogue reference, width/depth/height in cm, mounting, outline exponent,
// rim thickness, rear tap deck, overflow. Inset height is above the worktop.
export const rocaBasins = Object.freeze({
  'roca-a32768j000': ['Ona Round 37', 37,37,12.5,'top',1,.7,false,false],
  'roca-a327691000': ['Tura 45',45,35,13.5,'top',.48,1.1,false,false],
  'roca-a3270y2000': ['Gap prostokątna 60',60,37,13,'top',.35,1.1,false,true],
  'roca-a3270y1000': ['Gap owalna 55',55,39,13,'top',1,1.1,false,true],
  'roca-a3270y0000': ['Gap owalna 55 z otworem',55,40,13,'top',1,1.1,true,true],
  'roca-a327502000': ['Inspira Soft 37',37,37,14,'top',.65,.6,false,false],
  'roca-a327523000': ['Inspira Round 37',37,37,14,'top',1,.6,false,false],
  'roca-a327532000': ['Inspira Square 37',37,37,14,'top',.30,.6,false,false],
  'roca-a327a15000': ['Ohtake 38',38,38,18.1,'top',1,.7,false,false,4],
  'roca-a327a1p000': ['Ohtake 62,5',62.5,38.5,18.5,'top',1,.7,false,false,5],
  'roca-a32768m000': ['Ona 60',60,40,8,'inset',.32,.8,false,true,0,12.1],
  'roca-a32768l000': ['Ona 50 z otworem',50,45,8,'inset',.32,.8,true,true,0,12.1],
  'roca-a3270y8000': ['Gap prostokątna 60',60,37,4,'inset',.32,1,false,true,0,11],
  'roca-a3270ya000': ['Gap prostokątna 60 z otworem',60,39,4,'inset',.32,1,true,true,0,11],
  'roca-a3270y5000': ['Gap owalna 55',55,39,4,'inset',1,1,false,true,0,11],
  'roca-a3270y4000': ['Gap okrągła 40 z otworem',40,40,4,'inset',1,1,true,true,0,11],
  'roca-a3270yc000': ['Gap owalna 55',55,35,16,'under',1,2.2,false,true],
  'roca-a3270yf000': ['Gap prostokątna 55',55,35,16,'under',.32,2.2,false,true],
  'roca-a3270ye000': ['Gap prostokątna 40',40,35,16,'under',.32,2.2,false,true],
  'roca-a3270yb000': ['Gap okrągła 35',35,35,16,'under',1,2.2,false,true]
});

const N = 96, white = 0xf6f5f2;
const signedPow = (x,p) => Math.sign(x)*Math.pow(Math.abs(x),p);
function ring(w,d,p,y,z=0,wave=0) {
  return Array.from({length:N},(_,i)=>{
    const a=2*Math.PI*i/N;
    return [w/2*signedPow(Math.cos(a),p),y-wave*(1-Math.cos(a))/2,z+d/2*signedPow(Math.sin(a),p)];
  });
}
function add(group,geometry,color=white) {
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color}));
  group.add(mesh); return mesh;
}
function loft(group,rings,color=white) {
  const g=new THREE.BufferGeometry(), idx=[];
  g.setAttribute('position',new THREE.Float32BufferAttribute(rings.flat(2),3));
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<N;i++) {
    const a=j*N+i,b=j*N+(i+1)%N,c=b+N,d=a+N;
    idx.push(a,d,b,b,d,c);
  }
  g.setIndex(idx);g.computeVertexNormals();add(group,g,color);
}
// Planar ceramic shelf or bottom, with actual triangulated openings.
function plane(group,outer,holes=[],up=true,color=white) {
  const points=[...outer,...holes.flat()];
  const to2=r=>r.map(([x,,z])=>new THREE.Vector2(x,z));
  const faces=THREE.ShapeUtils.triangulateShape(to2(outer),holes.map(to2));
  const idx=[];
  for(const [a,b,c] of faces) {
    const A=points[a],B=points[b],C=points[c];
    const ny=(B[2]-A[2])*(C[0]-A[0])-(B[0]-A[0])*(C[2]-A[2]);
    idx.push(...((ny>0)===up?[a,b,c]:[a,c,b]));
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  g.setIndex(idx);g.computeVertexNormals();add(group,g,color);
}
export function buildRocaBasin(group,id) {
  const [,w,d,h,kind,p,t,tap,overflow,wave=0,well=0]=rocaBasins[id];
  // Inset bowls include the hidden ceramic below the worktop. The bottom is Y=0.
  const H=kind==='inset'?Math.max(h,well)+3:h;
  const foot=kind==='top'?(wave?.45:p===1?.58:.76):.76;
  const flange=kind==='top'?0:kind==='inset'?h:1.2;
  const rear=tap?(p===1?10:9):0;
  const iw=w-2*t, iz=d-2*t-rear, z=rear/2;
  const outer=ring(w,d,p,H,0,wave);
  const inner=ring(iw,iz,p,H-.22,z,wave);
  const base=ring(w*foot,d*foot,p,0);
  const shoulder=H-flange;
  const outerRings=[base,ring(w*(foot+.035),d*(foot+.035),p,.45),
    ring(w*(kind==='top'?.86:.88),d*(kind==='top'?.86:.88),p,H*.35,0,wave*.18)];
  if(kind!=='top') outerRings.push(ring(w-1.6,d-1.6,p,Math.max(H*.35+.2,shoulder-.3)),ring(w,d,p,shoulder));
  else outerRings.push(ring(w*.97,d*.97,p,H*.75,0,wave*.65));
  outerRings.push(ring(w,d,p,H-.35,0,wave),outer);
  loft(group,outerRings);plane(group,base,[],false);
  if(tap) {
    // Rear shelf: real through-hole for a 35 mm tap, not a dark decal.
    const tz=-d/2+4.4;
    const hole=ring(3.5,3.5,1,H,tz);
    plane(group,outer,[inner,hole]);
    const lower=ring(3.5,3.5,1,H-1.1,tz);
    loft(group,[hole,lower]);plane(group,lower,[],true,0x44484a);
  } else loft(group,[outer,inner]);
  const bottomY=kind==='under'?H-11:kind==='inset'?H-well:Math.max(1.4,H*.16);
  const bottomScale=p===1?.40:.59;
  const basinBottom=ring(iw*bottomScale,iz*bottomScale,p,bottomY,z*.5);
  loft(group,[inner,ring(iw*.97,iz*.97,p,H-1.1,z,wave*.9),
    ring(iw*.87,iz*.87,p,bottomY+(H-bottomY)*.56,z*.85,wave*.45),
    ring(iw*.68,iz*.68,p,bottomY+1.6,z*.6),basinBottom]);
  const outlet=ring(4.5,4.5,1,bottomY,z*.5);
  plane(group,basinBottom,[outlet]);
  loft(group,[outlet,ring(4.5,4.5,1,bottomY-.65,z*.5)],0x767d80);
  const plug=add(group,new THREE.CylinderGeometry(2.1,2.1,.16,48),0xb9c0c3);
  plug.position.set(0,bottomY-.28,z*.5);
  if(overflow) {
    const o=add(group,new THREE.SphereGeometry(1,24,12),0x55595a);
    o.scale.set(1.35,.38,.16);o.position.set(0,H-2.2,z-iz/2+1.1);
  }
}
