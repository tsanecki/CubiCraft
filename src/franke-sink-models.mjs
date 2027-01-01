import * as THREE from 'three';

// Catalogue dimensions in cm: width, front-to-back, bowl width/depth/height.
// Bowl positions, fillets, wall thickness and drain details are approximations.
const specs = {
  'franke-bfg-611-62': { w:62,d:50,c:0x777572,b:[[34,42,20,-10,0,3]], dr:[9,28,5] },
  'franke-bfg-611-97': { w:97,d:50,c:0xb5a28e,b:[[45,42,20,-22,0,3]], dr:[4,45,8] },
  'franke-bfg-651-78': { w:78,d:50,c:0x303033,b:[[34,42,20,-19,0,3],[15,29,10,7,0,2]], dr:[17,35,5] },
  'franke-ubg-610-50': { w:56,d:50,c:0xeeeae4,b:[[50.3,42.5,23,0,1.5,2.4]] },
  'franke-kng-pro-110-52': { w:56,d:46,c:0x292a2b,b:[[52,42,20,0,0,1.6]], ledge:true },
  'franke-bxx-pro-210-50-tl': { w:53,d:51,c:0xb9bec1,b:[[50,41,20,0,3,1.2]], steel:true, ledge:true, tap:true },
  'franke-mrg-620-35-35': { w:76,d:51,c:0x292a2b,b:[[34.7,40,20,-18.3,3,1.6],[34.6,40,20,18.3,3,1.6]], cover:true },
  'franke-rog-611-62': { w:62,d:50,c:0x343438,b:[[40,40,20.5,-8,0,20]], dr:[14,28,4], r:5 },
  'franke-sid-610-49': { w:56,d:53,c:0xe9e6df,b:[[49,37,20,0,4,1.5]], tap:true },
  'franke-azg-611-86': { w:86,d:50,c:0x777572,b:[[36,46,21,-22,0,5]], dr:[0,40,7], r:4 }
};

function outline(w,d,r,x=0,z=0) {
  r=Math.min(r,w/2-.001,d/2-.001);
  const points=[];
  for(let k=0;k<4;k++) {
    const a=k*Math.PI/2, cx=x+(k===0||k===3?1:-1)*(w/2-r), cz=z+(k<2?1:-1)*(d/2-r);
    for(let i=0;i<=12;i++) {
      const t=a+i*Math.PI/24;
      points.push([cx+r*Math.cos(t),cz+r*Math.sin(t)]);
    }
  }
  return points;
}
function mesh(group,geometry,color) {
  const m=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
  group.add(m); return m;
}
function plane(group,outer,holes,y,color,down=false) {
  const path=(p,pts)=>{pts.forEach(([x,z],i)=>i?p.lineTo(x,-z):p.moveTo(x,-z));p.closePath();return p;};
  const shape=path(new THREE.Shape(),outer);
  for(const h of holes) shape.holes.push(path(new THREE.Path(),h));
  const g=new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI/2);
  if(down){const idx=g.getIndex();for(let i=0;i<idx.count;i+=3){const a=idx.getX(i);idx.setX(i,idx.getX(i+2));idx.setX(i+2,a);}g.computeVertexNormals();}
  mesh(group,g,color).position.y=y;
}
function loft(group,rings,color,reverse=false) {
  const p=[],indices=[],n=rings[0][0].length;
  for(const [pts,y] of rings) for(const [x,z] of pts) p.push(x,y,z);
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<n;i++) {
    const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;
    indices.push(...(reverse?[a,b,c,b,d,c]:[a,c,b,b,c,d]));
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();mesh(group,g,color);
}
function disk(group,r,h,x,y,z,c) {
  const m=mesh(group,new THREE.CylinderGeometry(r,r,h,40),c);m.position.set(x,y,z);return m;
}
function drain(group,x,y,z,cover) {
  disk(group,4.5,.16,x,y+.08,z,0xaab0b3);
  disk(group,3.8,.12,x,y+.2,z,cover?0x77797b:0x45494c);
  if(!cover){disk(group,2.8,.12,x,y+.28,z,0xaeb4b6);for(let i=0;i<8;i++){const a=i*Math.PI/4;disk(group,.38,.04,x+2*Math.cos(a),y+.36,z+2*Math.sin(a),0x34383b);}}
}
export function buildFrankeSink(group,id) {
  const s=specs[id];if(!s)throw new Error(`Unknown Franke sink: ${id}`);
  const t=s.steel?.12:.65,top=Math.max(...s.b.map(b=>b[2]))+t,outer=outline(s.w,s.d,s.r??1.8);
  const holes=s.b.map(([w,d,h,x,z,r])=>outline(w,d,r,x,z));
  if(s.tap) holes.push(outline(3.5,3.5,1.75,0,-s.d/2+3.5));
  plane(group,outer,holes,top,s.c);
  // Thin flange underside, leaving the bowl openings clear.
  const lowerHoles=s.b.map(([w,d,h,x,z,r])=>outline(w+2*t,d+2*t,r+t,x,z));
  if(s.tap) lowerHoles.push(holes[holes.length-1]);
  plane(group,outer,lowerHoles,top-t,s.c,true);
  loft(group,[[outer,top-t],[outer,top]],s.c);
  if(s.tap){const h=holes[holes.length-1];loft(group,[[h,top],[h,top-t]],s.c);}
  for(const [w,d,h,x,z,r] of s.b) {
    const base=top-h, taper=s.steel?1.2:3.0;
    const ring=(inset,y,extra=0)=>[outline(w-2*inset+2*extra,d-2*inset+2*extra,Math.max(.5,r-inset)+extra,x,z),y];
    const inner=[ring(0,top),ring(.25,top-.35)];
    if(s.ledge) inner.push(ring(.45,top-2),ring(1.05,top-2.2));
    inner.push(ring(taper*.65,base+2),ring(taper,base+.5),ring(taper+.5,base));
    loft(group,inner,s.c);plane(group,inner.at(-1)[0],[],base,s.c);
    const exterior=[ring(taper+.5,base-t,t),ring(taper,base+.5,t),ring(taper*.65,base+2,t),ring(0,top-t,t)];
    loft(group,exterior,s.c);plane(group,exterior[0][0],[],base-t,s.c,true);
    drain(group,x,base,z,s.cover);
    // Recessed-looking overflow marker on the back wall.
    const o=mesh(group,new THREE.BoxGeometry(3.2,.65,.15),0x55595a);o.position.set(x,top-3,z-d/2+.8);
  }
  if(s.dr) {
    const [left,right,count]=s.dr;
    for(let i=0;i<count;i++){
      const z=-s.d*.34+i*(s.d*.68/(count-1));
      const g=new THREE.BoxGeometry(right-left,.22,.52);
      const rib=mesh(group,g,new THREE.Color(s.c).multiplyScalar(.86));rib.position.set((left+right)/2,top+.11,z);
    }
  }
}
