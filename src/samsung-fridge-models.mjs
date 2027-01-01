import * as THREE from 'three';

// Catalogue dimensions in mm; geometry in cm. Closed doors, front +Z.
// code, width, height, depth, layout, finish, exterior feature
const inox = 0xb9bec1, graphite = 0x43484d, black = 0x202327, white = 0xf0f0ed;
export const samsungFridges = [
  ['RB38C7B6AB1',595,2030,658,'combi',graphite],
  ['RB38C7B5C22',595,2030,658,'combi',black],
  ['RB38C7B5C12',595,2030,658,'combi',white],
  ['RB38T607BS9',595,2030,658,'combi',inox],
  ['RB34C603CWW',595,1853,658,'combi',white],
  ['RB34C675EBN',595,1853,658,'combi',black,'display'],
  ['BRB38G705DWW',690,1935,550,'built',white],
  ['BRB80F30ADF0',540,1935,550,'built',white],
  ['BRB80F26ACS0',540,1775,550,'built',white],
  ['RR39C7BJ5S9',595,1860,694,'single',inox,'handle'],
  ['RZ32C7BBES9',595,1860,694,'single',inox,'handle-display'],
  ['RS65R54422C',912,1780,716,'side',black,'water'],
  ['RS90F66BEF',912,1784,726,'side',graphite,'hub-water'],
  ['RF65DG9H0EB1',912,1830,723,'multi',graphite,'hub'],
  ['RM90F67CEC',912,1833,731,'multi',graphite,'smallhub'],
  ['RF24BB620EB1',908,1778,730,'french',graphite],
  ['RF65DB960E22',912,1853,731,'multi',black],
  ['RM70F63NER',912,1853,683,'multi',inox],
  ['RF50C530EB1',813,1776,715,'french',graphite,'water'],
  ['RF48A400EB4',833,1793,740,'multi',graphite,'display'],
];

export function buildSamsungFridge(group, code) {
  const spec = samsungFridges.find(row => row[0] === code);
  if (!spec) throw new Error('Unknown Samsung refrigerator: ' + code);
  const [, W,H,D,layout,finish,feature=''] = spec;
  const [w,h,d] = [W,H,D].map(v=>v/10);
  const built = layout === 'built', handled = feature.includes('handle');
  const face = d/2 - (handled ? 5 : 0);
  const detail = 0.18, front = face-detail;
  const doorDepth = built ? 4 : layout === 'combi' ? 6.3 : 8;
  const rear = front-doorDepth;
  const base = built ? 1 : 3.2;
  const gap = built ? 0.7 : 0.48;
  const seam = 0x25282b;
  const materials = new Map();
  function mat(color) {
    if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color}));
    return materials.get(color);
  }
  function box(color,x0,x1,y0,y1,z0,z1) {
    if (x1<=x0 || y1<=y0 || z1<=z0) throw new Error('Invalid refrigerator part');
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0),mat(color));
    mesh.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
    group.add(mesh);
  }
  const bodyColor = built ? 0xd4d6d5 : finish===white ? 0xd9dbda : 0x53575a;
  box(bodyColor,-w/2,w/2,0,h,-d/2,rear);
  // Recessed dark backing visible between separate door panels.
  box(built?0xb7b9b8:seam,-w/2+0.15,w/2-0.15,base,h-0.15,rear,rear+0.8);
  const doors=[];
  const left=-w/2+0.12,right=w/2-0.12,top=h-0.12;
  const split = base+(h-base)*(built ? 0.34 : layout==='combi' ? (h>195?0.34:0.38) : 0.43);
  const door=(x0,x1,y0,y1)=>doors.push({x0,x1,y0,y1});
  if(layout==='single') door(left,right,base,top);
  else if(layout==='side') {
    const mid=-w*0.055;
    door(left,mid-gap/2,base,top); door(mid+gap/2,right,base,top);
  } else if(layout==='multi'||layout==='french') {
    if(layout==='french') door(left,right,base,split-gap/2);
    else {door(left,-gap/2,base,split-gap/2);door(gap/2,right,base,split-gap/2);}
    door(left,-gap/2,split+gap/2,top);door(gap/2,right,split+gap/2,top);
  } else {door(left,right,base,split-gap/2);door(left,right,split+gap/2,top);}
  // The door face is assembled around the dispenser opening, not covered by a black decal.
  for(const [i,p] of doors.entries()) {
    const {x0,x1,y0,y1}=p, dw=x1-x0, dh=y1-y0;
    const water=feature.includes('water') && (layout==='side'?i===0:i===doors.length-2);
    box(finish,x0,x1,y0,y1,rear+0.8,water?front-3:front);
    if(water) {
      const a=x0+dw*0.19,b=x1-dw*0.19,c=y0+dh*(layout==='side'?0.50:0.25),e=c+Math.min(31,dh*0.39);
      box(finish,x0,a,y0,y1,front-3,front);box(finish,b,x1,y0,y1,front-3,front);
      box(finish,a,b,y0,c,front-3,front);box(finish,a,b,e,y1,front-3,front);
      box(0x171b1e,a,b,c,e,front-3,front-2.7);
      box(0x666d72,a,b,c,c+0.8,front-2.7,front);
      box(0x30363a,(a+b)/2-4,(a+b)/2+4,e-11,e-3,front-2.7,front-1.6);
    }
    if(built) {
      for(const yy of [y0+5,y1-5]) box(0x9ca1a2,x1-5,x1-1,yy-1,yy+1,front,face);
    } else if(handled) {
      const x=x0+4, cy=y0+dh*0.57;
      for(const yy of [cy-19,cy+19]) box(inox,x-1.2,x+1.2,yy-1.3,yy+1.3,front,face+3.8);
      box(inox,x-1.1,x+1.1,cy-20,cy+20,face+3.6,d/2);
    } else if(!water && layout!=='side') {
      const upper=y0>split-1;
      const yy=upper?y0+0.5:y1-1.3;
      box(seam,x0+1.5,x1-1.5,yy,yy+0.8,front,face);
    }
    if(feature.includes('hub') && i===doors.length-1) {
      const small=feature==='smallhub', sw=small?15:Math.min(dw-6,29), sh=small?12:46;
      const cx=(x0+x1)/2,cy=y0+dh*0.61;
      box(0x111417,cx-sw/2,cx+sw/2,cy-sh/2,cy+sh/2,front,face);
      box(0x293740,cx-sw/2+0.65,cx+sw/2-0.65,cy-sh/2+0.65,cy+sh/2-0.65,face,Math.min(d/2,face+0.01));
    } else if(feature.includes('display') && i===doors.length-1) {
      const cx=(x0+x1)/2,cy=y0+dh*0.77;
      box(0x20272b,cx-3,cx+3,cy-7,cy+7,front,face);
      for(const yy of [cy-2,cy+2]) box(0x9bb7c1,cx-1.2,cx+1.2,yy,yy+0.25,face,face+0.01);
    }
  }
  // Ensure the exact closed envelope even on plain door variants.
  box(bodyColor,-w/2,w/2,h-0.12,h,-d/2,handled?face:d/2);
}
