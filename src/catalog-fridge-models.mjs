// Closed-door planning models; dimensions in cm (width, height, depth).
const rows = [
  ['Bosch', 'KGN39AIAU', [60,203,66.5], false, 'combi', 0xb9bec1, ''],
  ['Bosch', 'KGN36VWED', [60,186,66], false, 'combi', 0xf0f0ee, ''],
  ['Bosch', 'KGN49XLEA', [70,203,67], false, 'combi', 0xb9bec1, ''],
  ['Bosch', 'KGN39OCAF', [60,203,66.5], false, 'combi', 0x343638, ''],
  ['Bosch', 'KAD93VIFP', [90.8,178.7,70.7], false, 'side', 0xb9bec1, 'dispenser'],
  ['Bosch', 'KFN96AXEA', [90.5,183,73.1], false, 'cross', 0x343638, ''],
  ['Bosch', 'KIN86VFE0', [54.1,177.2,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Bosch', 'KIN96NSE0', [54.1,193.5,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Bosch', 'KIR81ADD0', [55.8,177.2,54.8], true, 'single', 0xe7e8e6, ''],
  ['Bosch', 'KUR15AFF0', [59.8,82,54.8], true, 'under', 0xe7e8e6, ''],
  ['Siemens', 'KG39NAIAT', [60,203,66.5], false, 'combi', 0xb9bec1, ''],
  ['Siemens', 'KG49NAIEA', [70,203,67], false, 'combi', 0xb9bec1, ''],
  ['Siemens', 'KS36VVIEP', [60,186,65], false, 'single', 0xb9bec1, ''],
  ['Siemens', 'KA93GAIDP', [90.8,178.7,70.7], false, 'side', 0xb9bec1, 'dispenser'],
  ['Siemens', 'KF96DPXEA', [90.5,183,73.1], false, 'french', 0x343638, 'dispenser'],
  ['Siemens', 'KI86NADD0', [55.8,177.2,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Siemens', 'KI96NVFD0', [55.8,193.5,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Siemens', 'KI96NNSE0', [54.1,193.5,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Siemens', 'KI86NVFE0G', [54.1,177.2,54.8], true, 'combi', 0xe7e8e6, ''],
  ['Siemens', 'KI81RADD0', [55.8,177.2,54.8], true, 'single', 0xe7e8e6, ''],
  ['Hisense', 'RB440N4AFA', [59.5,201.7,57.9], false, 'combi', 0x343638, ''],
  ['Hisense', 'RB390N4WBE', [59.5,186,58.9], false, 'combi', 0x343638, 'dispenser'],
  ['Hisense', 'RB645N4BFE1', [70.4,200,69.4], false, 'combi', 0x343638, ''],
  ['Hisense', 'RT267D4AWF', [55,143.4,54.2], false, 'top', 0xf0f0ee, ''],
  ['Hisense', 'RR106D4CBE', [48,86.7,45.1], false, 'compact', 0x343638, ''],
  ['Hisense', 'RQ760N4IFE', [91.4,178.5,72.5], false, 'cross', 0x343638, 'smart'],
  ['Hisense', 'RS694N4TFE', [91,179.3,68.7], false, 'side', 0x343638, 'dispenser'],
  ['Hisense', 'RIB312F4AWE', [54,177.2,54], true, 'combi', 0xe7e8e6, ''],
  ['Hisense', 'RIB291F4AWE', [54,176.8,54], true, 'combi', 0xe7e8e6, ''],
  ['Hisense', 'RUL178D4AWE', [59.5,81.8,54.5], true, 'under', 0xe7e8e6, '']
];
export const catalogFridgeModels = Object.freeze(Object.fromEntries(rows.map(([manufacturer,name,dimensions,builtIn,layout,color,feature]) => [
  manufacturer.toLowerCase()+'-'+name.toLowerCase(), {manufacturer,name,dimensions,builtIn,layout,color,feature}
])));

export function buildCatalogFridge(THREE, group, model) {
  const [w,h,d] = model.dimensions;
  const {color, layout, builtIn} = model;
  function box(x0,y0,z0,x1,y1,z1,c) {
    if (!(x1>x0 && y1>y0 && z1>z0)) throw new Error('Invalid refrigerator part');
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0), new THREE.MeshStandardMaterial({color:c}));
    mesh.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
    group.add(mesh);
  }
  const l=-w/2,r=w/2,back=-d/2,front=d/2;
  const base=layout==='under'?10:layout==='compact'?3:2;
  const face=front-(builtIn?0:0.8), seam=0.25, doorBack=face-4;
  box(l,base,back,r,h,doorBack,color);
  box(l+2,0,back+2,r-2,base,doorBack,0x44484b);
  box(l+0.2,base,doorBack,r-0.2,h,doorBack+0.15,0x34383b);
  function door(x0,y0,x1,y1,handleSide='left',horizontal=false) {
    box(x0,y0,doorBack+0.15,x1,y1,face,color);
    if (builtIn) {
      // Furniture panel is supplied by the cabinet, not this model.
      for(const y of [y0+2,y1-2]) box(x1-3,y-0.5,face-0.2,x1-0.5,y+0.5,face,0xa5a9aa);
      return;
    }
    if(horizontal) box(x0+5,y1-4,face,x1-5,y1-2,front,0x62676b);
    else {
      const x=handleSide==='left'?x0+2:x1-3.1;
      const mid=y0+(y1-y0)*0.65, len=Math.min(32,(y1-y0)*0.35);
      box(x,mid-len/2,face,x+1.1,mid+len/2,front,0x646a6e);
    }
  }
  if(layout==='combi') {
    const split=builtIn?69.5:h*0.36;
    door(l+0.15,base+seam,r-0.15,split-seam,'left',!builtIn);
    door(l+0.15,split+seam,r-0.15,h-0.15);
  } else if(layout==='top') {
    const split=h*0.73;
    door(l+0.15,base+seam,r-0.15,split-seam);
    door(l+0.15,split+seam,r-0.15,h-0.15);
  } else if(layout==='cross') {
    for (const [x0,x1,side] of [[l+0.15,-seam,'right'],[seam,r-0.15,'left']]) {
      door(x0,base+seam,x1,h*0.38-seam,side);
      door(x0,h*0.38+seam,x1,h-0.15,side);
    }
  } else if(layout==='side') {
    door(l+0.15,base+seam,-1.6,h-0.15,'right');
    door(1.6,base+seam,r-0.15,h-0.15,'left');
    box(-1.6,base,back,1.6,h,doorBack,0x232527);
  } else if(layout==='french') {
    door(l+0.15,base+seam,r-0.15,h*0.19-seam,'left',true);
    door(l+0.15,h*0.19+seam,r-0.15,h*0.38-seam,'left',true);
    door(l+0.15,h*0.38+seam,-seam,h-0.15,'right');
    door(seam,h*0.38+seam,r-0.15,h-0.15,'left');
  } else door(l+0.15,base+seam,r-0.15,h-0.15);
  if (!builtIn && model.feature) {
    const x = layout === 'combi' ? 0 : -w*0.25;
    const y = h*0.65;
    box(x-6,y-9,face,x+6,y+9,front,0x202428);
    if (model.feature === 'smart') box(w*0.25-9,h*0.55,face,w*0.25+9,h*0.88,front,0x263645);
    box(x-3,y+5,face,x+3,y+6,front,0x7d919e);
  }
  if(layout==='under') {
    box(l+0.5,1,doorBack,r-0.5,base-0.5,front,0x55595b);
    for(let i=0;i<5;i++) box(l+2,1.5+i*1.4,front-0.12,r-2,2+i*1.4,front,0x25282a);
  }
}
