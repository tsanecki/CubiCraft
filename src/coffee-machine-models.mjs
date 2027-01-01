// Approximate planning envelopes in cm, width / height / depth.
// These procedural models are not manufacturer CAD or installation templates.
const rows = [
 ['De’Longhi','ECAM22.110.SB Magnifica S',[23,34,43],'auto','wand',0x969da0,'dial'],
 ['De’Longhi','ECAM350.55.B Dinamica',[23.6,34.8,42.9],'auto','milk',0x242629,'screen'],
 ['De’Longhi','EC685.M Dedica',[14.9,30.5,33],'manual','wand',0xb7bdc0,'buttons'],
 ['De’Longhi','EC9155.W La Specialista Arte',[28.5,40,36.5],'grinder','wand',0xe8e8e4,'dial'],
 ['De’Longhi','EXAM440.55.B Rivelia',[24.5,38.5,43],'auto','milk',0x303235,'touch'],
 ['Philips','EP2220/10',[24.6,37.1,43.3],'auto','wand',0x26282a,'buttons'],
 ['Philips','EP3246/70 LatteGo',[24.6,37.1,43.3],'auto','milk',0x999fa3,'buttons'],
 ['Philips','EP5447/90 LatteGo',[24.6,37.2,43.3],'auto','milk',0x303438,'screen'],
 ['Philips','EP5547/90 LatteGo',[24.6,37.1,43.3],'auto','milk',0x9da2a5,'touch'],
 ['Philips','EP2330/10 LatteGo',[24.6,37.1,43.3],'auto','milk',0x25282b,'buttons'],
 ['Krups','EA8108 Essential',[24.5,36.5,33],'auto','wand',0x242628,'dial'],
 ['Krups','EA8918 Evidence',[24,37.2,36.3],'auto','hose',0x27292b,'screen'],
 ['Krups','EA897B Evidence Eco Design',[24,36.7,38],'auto','hose',0x363938,'buttons'],
 ['Krups','EA872B Intuition Preference',[28.5,40,39.8],'auto','hose',0x333639,'touch'],
 ['Krups','KP123B Mini Me',[16,30.5,24],'capsule','none',0x777d82,'buttons'],
 ['Siemens','TF301E19 EQ300',[25.1,38.3,43.3],'auto','wand',0x282a2d,'buttons'],
 ['Siemens','TQ505R09 EQ500',[27.6,37.3,45.2],'auto','milk',0x9ba0a2,'screen'],
 ['Siemens','TE653M11 EQ6 plus',[28,38.5,46.5],'auto','hose',0xa3a8ab,'buttons'],
 ['Siemens','TQ707R03 EQ700',[30.9,38,46.7],'auto','milk',0x34383b,'touch'],
 ['Siemens','TQ903R09 EQ900',[31.5,39.2,47],'auto','hose',0x34383b,'touch'],
 ['Jura','E6 Piano Black',[27,34.8,44.6],'auto','hose',0x252729,'screen'],
 ['Jura','E8 Piano Black',[28,35.1,44.6],'auto','hose',0x24272a,'screen'],
 ['Jura','ENA 4 Full Nordic White',[27.1,32.3,44.5],'auto','none',0xe8e9e7,'buttons'],
 ['Jura','ENA 8 Full Metropolitan Black',[27.1,32.3,44.5],'auto','hose',0x333639,'touch'],
 ['Jura','Z10 Aluminium White',[32,38,45],'auto','hose',0xc7c9c8,'touch'],
 ['Sage','SES450 Bambino',[19.5,31,32],'manual','wand',0xb6bcbf,'buttons'],
 ['Sage','SES500 Bambino Plus',[19.4,31,36],'manual','wand',0xb6bcbf,'buttons'],
 ['Sage','SES875 Barista Express',[32.5,40,31],'grinder','wand',0xb6bcbf,'dial'],
 ['Sage','SES878 Barista Pro',[35.4,40.6,41],'grinder','wand',0x35383b,'screen'],
 ['Sage','SES990 Oracle Touch',[39.2,45.4,37.3],'grinder','wand',0xb6bcbf,'touch']
];
export const coffeeMachineModels = Object.freeze(Object.fromEntries(rows.map(([manufacturer,name,dimensions,kind,milk,color,controls]) => {
 const id = 'coffee-' + (manufacturer === 'De’Longhi' ? 'delonghi' : manufacturer.toLowerCase()) + '-' + name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
 return [id,{manufacturer,name,dimensions,kind,milk,color,controls}];
})));
export function buildCoffeeMachine(THREE, group, model) {
 const [w,h,d]=model.dimensions, {kind,milk,color,controls}=model;
 const l=-w/2,r=w/2,b=-d/2,f=d/2;
 const dark=0x25282b, steel=0xa9afb2, black=0x131719;
 function box(x0,y0,z0,x1,y1,z1,c) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0),new THREE.MeshStandardMaterial({color:c}));
  mesh.position.set((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);group.add(mesh);
 }
 function cylinder(radius,height,x,y,z,c,axis='y') {
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,24),new THREE.MeshStandardMaterial({color:c}));
  if(axis==='z') mesh.rotation.x=Math.PI/2;
  mesh.position.set(x,y,z);group.add(mesh);
 }
 const manual=kind==='manual'||kind==='grinder', grinder=kind==='grinder', capsule=kind==='capsule';
 const face=b+d*(manual?.58:capsule?.62:.77), top=h*(grinder?.81:capsule?.9:1), base=h*.09;
 box(l,base,b,r,top,face,color);
 box(l,0,b,r,base,f,dark);
 box(l+.3,base-.25,face,r-.3,base,f-.2,steel);
 for(let i=1;i<=7;i++){const x=l+w*i/8;box(x-.08,base,face+.25,x+.08,base+.04,f-.4,black);}
 const headBottom=h*(manual?.55:capsule?.55:.58), headFront=f-d*(manual?.22:.08);
 box(l+.15,headBottom,face,r-.15,top-.12,headFront,color);
 const panelZ=headFront+.18;
 if(controls==='touch'||controls==='screen') {
  box(-w*.27,top-h*.16,headFront,w*.27,top-h*.045,panelZ,black);
  box(-w*.24,top-h*.145,panelZ,w*.24,top-h*.06,panelZ+.03,0x354956);
 } else {
  for(let i=-1;i<=1;i++) cylinder(Math.min(.65,w*.045),.28,i*w*.22,top-h*.10,headFront+.14,steel,'z');
  if(controls==='dial') cylinder(w*.065,.4,0,top-h*.10,headFront+.25,dark,'z');
 }
 const cx=grinder?w*.17:0;
 if(manual){
  cylinder(w*.13,1.3,cx,headBottom-.65,headFront-1.6,steel);
  cylinder(.65,f-headFront+1.6,cx,headBottom-1, (headFront-1.6+f)/2,dark,'z');
 } else {
  box(cx-w*.17,headBottom-h*.13,face,cx+w*.17,headBottom,headFront,black);
  for(const x of (capsule?[cx]:[cx-w*.055,cx+w*.055])) cylinder(.38,1.5,x,headBottom-h*.13-.75,headFront-1,steel);
 }
 if(milk==='wand') {
  const x=r-w*.13;
  cylinder(.35,h*.25,x,headBottom-h*.13,headFront-1,steel);
  cylinder(.52,h*.08,x,headBottom-h*.26,headFront-1,dark);
 } else if(milk==='milk') {
  box(l+.4,base,face+.3,l+w*.30,base+h*.40,f-.25,0xaab4b8);
  box(l+.4,base+h*.40,face+.3,l+w*.30,base+h*.45,f-.25,black);
 } else if(milk==='hose') {
  box(r-w*.18,headBottom-h*.14,face,r-.4,headBottom-h*.07,headFront,steel);
 }
 if(grinder) {
  box(l+w*.07,top,b+d*.13,l+w*.44,h-.25,b+d*.47,0x514f48);
  box(l+w*.05,h-.25,b+d*.11,l+w*.46,h,b+d*.49,black);
 } else if(capsule) {
  box(l+w*.19,top,b+d*.20,r-w*.19,h,b+d*.47,dark);
 } else {
  box(l+w*.12,h-.12,b+d*.14,r-w*.12,h,b+d*.46,dark);
 }
}
