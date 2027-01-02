// Closed position only. No exact CAD, drill coordinates or animation.
export function buildMagicCorner(THREE,group,fit){
  const dark=fit.model.finish==='anthracite';
  const materials={metal:new THREE.MeshStandardMaterial({color:dark?0x45494c:0xb5b9bd,metalness:.65,roughness:.36}),floor:new THREE.MeshStandardMaterial({color:dark?0x505357:0xc2c4c6,roughness:.75})};
  for(const part of fit.boxes){
    const [w,h,d]=part.size;
    const add=(size,center,material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);mesh.position.set(...center);group.add(mesh);};
    if(part.material==='wireFloor'){
      const n=Math.max(2,Math.ceil(w/2));
      for(let i=0;i<n;i++)add([.35,h,d],[part.center[0]-w/2+.175+(w-.35)*i/(n-1),part.center[1],part.center[2]],materials.metal);
    }else add(part.size,part.center,materials[part.material]);
  }
  // Every allocated material should be owned by a mesh or disposed now.
  if(!fit.boxes.some(p=>p.material==='floor'))materials.floor.dispose();
  return group;
}
