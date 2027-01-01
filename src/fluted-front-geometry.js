import * as THREE from 'three';
import { fluteSamples } from './custom-fronts.mjs';

export function flutedFrontGeometry(profile, width, height) {
  const samples = fluteSamples(profile, width);
  const b = profile.border;
  const xs = b ? [[0,0], ...samples, [width,0]] : samples;
  const ys = b ? [[0,0], [b,0], [b+Math.min(.03,(height-2*b)/3),1],
    [height-b-Math.min(.03,(height-2*b)/3),1], [height-b,0], [height,0]] : [[0,1],[height,1]];
  const points = [], indices = [];
  const nx = xs.length, ny = ys.length, size = nx*ny;
  for (const [y, factor] of ys) for (const [x, groove] of xs) {
    points.push(x-width/2, y-height/2, -groove*factor);
  }
  for (const [y] of ys) for (const [x] of xs) points.push(x-width/2, y-height/2, -profile.depth);
  const quad = (a,b,c,d) => indices.push(a,b,c,a,c,d);
  for (let j=0; j<ny-1; j++) for (let i=0; i<nx-1; i++) {
    const a=j*nx+i, b=a+1, c=b+nx, d=a+nx;
    quad(a,b,c,d); quad(a+size,d+size,c+size,b+size);
  }
  const perimeter = [];
  for (let i=0;i<nx;i++) perimeter.push(i);
  for (let j=1;j<ny;j++) perimeter.push(j*nx+nx-1);
  for (let i=nx-2;i>=0;i--) perimeter.push((ny-1)*nx+i);
  for (let j=ny-2;j>0;j--) perimeter.push(j*nx);
  for (let i=0;i<perimeter.length;i++) {
    const a=perimeter[i], b=perimeter[(i+1)%perimeter.length];
    quad(b,a,a+size,b+size);
  }
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  const uv = [];
  for (let i=0; i<points.length; i+=3) uv.push((points[i]+width/2)/width, (points[i+1]+height/2)/height);
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  indexed.setIndex(indices);
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  return geometry;
}
