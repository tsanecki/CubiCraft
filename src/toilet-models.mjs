import * as THREE from 'three';

// Centimetres, Y up, front +Z. Rings: [height, width, back, front, exponent].
function shell(group, name, rings, color) {
  const n = 64, vertices = [], indices = [];
  for (const [y,w,b,f,p] of rings) {
    for (let i=0;i<n;i++) {
      const a=2*Math.PI*i/n, s=Math.sin(a), c=Math.cos(a);
      vertices.push(w/2*Math.sign(s)*Math.abs(s)**p,y,(b+f)/2+(f-b)/2*Math.sign(c)*Math.abs(c)**p);
    }
  }
  for(let j=0;j<rings.length-1;j++) for(let i=0;i<n;i++) {
    const a=j*n+i,b=j*n+(i+1)%n,c=b+n,d=a+n;
    indices.push(a,b,d,b,c,d);
  }
  // Close the end rings with fan caps.
  for(const [j,reverse] of [[0,true],[rings.length-1,false]]) {
    const [y,,b,f]=rings[j], k=vertices.length/3;
    vertices.push(0,y,(b+f)/2);
    for(let i=0;i<n;i++) {const a=j*n+i,b=j*n+(i+1)%n; indices.push(...(reverse?[k,b,a]:[k,a,b]));}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color}));m.name=name;group.add(m);
}
const white=0xf5f4f1, seat=0xfdfdfc;
export function belloToilet(group) {
  shell(group,'Ceramic body',[[0,26,-32,17,.55],[.8,28,-33,19,.55],[8,29,-33,20,.55],[19,32,-33,23,.58],[30,35,-33,29,.65],[38,37,-33,32.5,.65],[40,38,-33,33,.65],[41,37.5,-33,32.8,.65]],white);
  shell(group,'Cistern',[[41,35,-33,-16,.24],[42,36,-33,-15,.24],[77.8,38,-33,-15,.24],[78.4,37.6,-32.8,-15.2,.24]],white);
  shell(group,'Cistern lid',[[78.5,37.6,-32.8,-15.2,.24],[79,38,-33,-15,.24],[80.5,37.6,-32.8,-15.2,.24],[80.7,36.8,-32.4,-15.6,.24]],white);
  shell(group,'Seat',[[41.1,35,-12,32,.65],[41.4,36,-12.5,32.5,.65],[42.2,36,-12.5,32.5,.65]],0xe4e4e0);
  shell(group,'Closed lid',[[42.3,36,-12.5,32.5,.65],[42.7,36.5,-13,32.7,.65],[43.5,35,-12.4,32,.65]],seat);
  const button=new THREE.Mesh(new THREE.CylinderGeometry(2.45,2.45,.3,48),new THREE.MeshStandardMaterial({color:0xb8bec3}));button.position.set(0,80.85,-24);group.add(button);
}
export function kasosToilet(group) {
  shell(group,'Ceramic body',[[0,27,-23.5,7,.55],[.8,30,-24.25,8,.55],[5,32,-24.25,12,.62],[15,35,-24.25,19,.75],[25,36.5,-24.25,23,.78],[32,37,-24.25,24.25,.78],[33,36.7,-24.25,24,.78]],white);
  shell(group,'Seat',[[33.1,35.6,-21,23.5,.78],[33.5,36,-21.5,24,.78],[34.4,36,-21.5,24,.78]],0xe4e4e0);
  shell(group,'Closed lid',[[34.55,36,-21.5,24,.78],[35,36.3,-21.5,24,.78],[36,35.6,-21,23.5,.78],[36.5,34.8,-20.5,23,.78]],seat);
}
