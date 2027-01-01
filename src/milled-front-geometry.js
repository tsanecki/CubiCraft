import * as THREE from 'three';
import { milledRecesses } from './milled-fronts.mjs';

// Closed solid: front with holes, sloped recess walls and floors, flat back.
export function milledFrontGeometry(profile,width,height) {
  const rectangle=[[0,0],[width,0],[width,height],[0,height]];
  const recesses=milledRecesses(profile,width,height);
  const positions=[],uv=[];
  function vertex([x,y],z) {
    positions.push(x-width/2,y-height/2,z); uv.push(x/width,y/height);
  }
  function triangle(a,b,c,za,zb,zc) { vertex(a,za);vertex(b,zb);vertex(c,zc); }
  function face(boundary,holes,z,back=false) {
    const vec=points=>points.map(([x,y])=>new THREE.Vector2(x,y));
    const all=[...boundary,...holes.flat()];
    for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(vec(boundary),holes.map(vec))) {
      const a=all[i],b=all[j],c=all[k];
      const ccw=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0;
      if(ccw!==back) triangle(a,b,c,z,z,z); else triangle(a,c,b,z,z,z);
    }
  }
  function sides(outer,inner,z0,z1,recess=false) {
    for(let i=0;i<outer.length;i++) {
      const j=(i+1)%outer.length;
      if(recess) {
        triangle(outer[i],outer[j],inner[j],z0,z0,z1);
        triangle(outer[i],inner[j],inner[i],z0,z1,z1);
      } else {
        triangle(outer[j],outer[i],inner[i],z0,z0,z1);
        triangle(outer[j],inner[i],inner[j],z0,z1,z1);
      }
    }
  }
  face(rectangle,recesses.map(r=>r.outer),0);
  for(const {outer,inner,depth} of recesses) {
    sides(outer,inner,0,-depth,true); face(inner,[],-depth);
  }
  face(rectangle,[],-profile.depth,true);
  sides(rectangle,rectangle,0,-profile.depth);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals(); geometry.computeBoundingBox();
  return geometry;
}
