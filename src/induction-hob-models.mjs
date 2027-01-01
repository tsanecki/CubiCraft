// Planning geometry, not OEM CAD. All dimensions in cm (width, height, depth).
// Electrolux heights are nominal planning heights inferred from installation depth.
const rows = [
  ['Bosch','PIB375FB1E',30.6,5.1,52.7,'domino','trim'],
  ['Bosch','PIE611BB5E',59.2,5.1,52.2,'round4','basic'],
  ['Bosch','PXX875D67E',81.6,22.3,52.7,'extract','trim'],
  ['Bosch','PXV975DC1E',91.6,5.1,52.7,'flex5','trim'],
  ['Electrolux','LIT30230C',29,4.4,52,'domino','basic'],
  ['Electrolux','EIV634',59,4.4,52,'bridge4','slider'],
  ['Electrolux','EIV835',78,4.4,52,'bridge5','slider'],
  ['Electrolux','EIV9467',91,4.4,52,'flex6','slider'],
  ['Whirlpool','WS Q0530 NE',28.4,5.4,51,'domino','basic'],
  ['Whirlpool','WL S6960 BF',59,5.4,51,'bridge4','slider'],
  ['Whirlpool','WL B5860 AL',59.8,5.4,51.8,'bridge4','trim'],
  ['Whirlpool','WF S1577 CPNE',77,5.4,51,'bridge4','slider'],
  ['Samsung','NZ64T3706A1',59,6,52,'round4','basic'],
  ['Samsung','NZ64B5066GK',59,4.8,52,'flex4','slider'],
  ['Samsung','NZ84C5047GK',80,4.8,52,'asym4','slider'],
  ['Samsung','NZ84T9747VK',83,21.1,51.5,'extract','slider'],
  ['Amica','PI3510U',30,7.2,52.2,'domino','basic'],
  ['Amica','PIM6541PHTSUN 3.0',59.2,4.9,52.2,'bridge4','slider'],
  ['Amica','PI7553PHTSU 2.0',78,5.4,52.2,'bridge5','slider'],
  ['Amica','PID7541PHTSU HC 3.0',78,4.9,52.2,'asym4','slider']
];
export const inductionHobModels = Object.freeze(Object.fromEntries(rows.map(([manufacturer,name,w,h,d,layout,finish]) => [
  'hob-' + manufacturer.toLowerCase() + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),
  { manufacturer,name,dimensions:[w,h,d],layout,finish }
])));

export function buildInductionHob(THREE, group, model) {
  const [w,h,d]=model.dimensions;
  const {layout,finish}=model;
  const glass=0.45, ink=0x9ba0a3;
  function box(x,y,z,a,b,c,color) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),new THREE.MeshStandardMaterial({color}));
    mesh.position.set(x,y,z); group.add(mesh);
  }
  // The glass overhangs the inset chassis. Chassis is indicative, not a cut-out template.
  box(0,(h-glass)/2,0,w-2.8,h-glass,d-3,0x44484c);
  box(0,h-glass/2-0.025,0,w,glass-0.05,d,0x16191d);
  if(finish==='trim') for(const s of [-1,1]) box(s*(w/2-0.28),h-glass/2,0,0.56,glass,d,0xa0a5a8);
  // Printed markings are thin solids inside the nominal height envelope.
  function mark(x,z,a,c,angle=0,color=ink) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(a,0.025,c),new THREE.MeshStandardMaterial({color}));
    mesh.position.set(x,h-0.0125,z); mesh.rotation.y=angle; group.add(mesh);
  }
  function ring(x,z,r) {
    const n=48;
    for(let i=0;i<n;i++) {
      const a=2*Math.PI*i/n;
      mark(x+r*Math.cos(a),z+r*Math.sin(a),2*r*Math.PI/n+0.02,0.075,-a-Math.PI/2);
    }
  }
  function flex(x,z,a=18,c=17) {
    for(const s of [-1,1]) { mark(x,z+s*c/2,a,0.09); mark(x+s*a/2,z,0.09,c); }
    mark(x,z,1.8,0.08); mark(x,z,0.08,1.8);
  }
  const rear=-d*0.25, front=d*0.15;
  if(layout==='domino') { ring(0,rear,9); ring(0,front,7); }
  else if(layout==='flex6') for(const x of [-w*0.31,0,w*0.31]) for(const z of [rear,front]) flex(x,z);
  else if(layout==='flex5'||layout==='bridge5') {
    const x=w*0.32;
    for(const z of [rear,front]) { flex(-x,z); if(layout==='flex5') flex(x,z); else ring(x,z,7.5); }
    ring(0,-d*0.05,11.5);
  } else if(layout==='asym4') {
    flex(-w*0.31,rear); flex(-w*0.31,front); ring(0,-d*0.07,12); ring(w*0.32,-d*0.1,7);
  } else {
    const x=w*(layout==='extract'?0.32:0.25);
    for(const z of [rear,front]) {
      if(layout==='round4') ring(-x,z,z===rear?10:7);
      else flex(-x,z);
      if(layout==='flex4'||layout==='extract') flex(x,z);
      else ring(x,z,z===rear?7.2:9);
    }
    if(layout==='extract') {
      mark(0,-d*0.05,w*0.16,d*0.68,0,0x080a0b);
      for(let i=-5;i<=5;i++) mark(i*w*0.012,-d*0.05,0.12,d*0.64,0,0x55595b);
    }
  }
  // Discrete touch control symbols (off-state, no illuminated digits).
  const controlZ=d*0.39, count=layout==='domino'?2:4;
  for(let i=0;i<count;i++) {
    const x=(i-(count-1)/2)*Math.min(11,w/(count+1));
    if(finish==='basic') {mark(x-1,controlZ,1,0.1);mark(x+1,controlZ,1,0.1);mark(x+1,controlZ,0.1,1);}
    else for(let j=-3;j<=3;j++) mark(x+j*0.55,controlZ,0.35,0.11);
  }
  mark(-w*0.42,controlZ,1,0.1); mark(-w*0.42,controlZ,0.1,1);
}
