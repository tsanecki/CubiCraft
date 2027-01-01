// Dimensions: width, height, depth in cm, excluding furniture doors and wall spacers.
// Closed-door planning models, not manufacturer CAD.
const rows = [
  ['CNsfd 5203', [59.7,185.5,67.5], false, 'combi', 0xb9bec1],
  ['CBNsda 575i', [59.7,201.5,67.5], false, 'combi', 0xa5aaad],
  ['SRd 5220', [59.7,185.5,67.5], false, 'single', 0xf0f0ee],
  ['Rc 1400', [55,85,60.7], false, 'compact', 0xf0f0ee],
  ['XRFbd 5220', [122.6,185.5,67.5], false, 'side', 0x343638],
  ['CBNes 6256', [91,203.9,61.5], false, 'french', 0xb8bdc1],
  ['ICBNdi 5163', [55.9,177,54.6], true, 'combi', 0xe7e8e6],
  ['IRBdi 5170', [55.9,177,54.6], true, 'single', 0xe7e8e6],
  ['IRd 3900', [55.9,87.2,54.6], true, 'single', 0xe7e8e6],
  ['UIK 1510', [59.7,82,55], true, 'under', 0xe7e8e6]
];
export const liebherrModels = Object.freeze(Object.fromEntries(rows.map(([name, dimensions, builtIn, layout, color]) => [
  'liebherr-' + name.toLowerCase().replace(/ /g, '-'), {name, dimensions, builtIn, layout, color}
])));

export function buildLiebherr(THREE, group, model) {
  const [w,h,d] = model.dimensions;
  const {color, layout, builtIn} = model;
  function box(x0,y0,z0,x1,y1,z1,c) {
    if (!(x1>x0 && y1>y0 && z1>z0)) throw new Error('Invalid Liebherr part');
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
  if(layout==='under') {
    box(l+0.5,1,doorBack,r-0.5,base-0.5,front,0x55595b);
    for(let i=0;i<5;i++) box(l+2,1.5+i*1.4,front-0.12,r-2,2+i*1.4,front,0x25282a);
  }
}
