// A corner always wins over an edge within the same acquisition tolerance.
export function nearestSnap(point, corners, edges, tolerance, project, screenPoint, pixels = 14) {
  const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
  function best(candidates, kind) {
    let result = null;
    for (const candidate of candidates) {
      const d = distance(point,candidate);
      if (d > tolerance) continue;
      const projected = project(candidate);
      if (!projected || distance(projected,screenPoint) > pixels) continue;
      if (!result || d < result.distance) result = { point:candidate, distance:d, kind };
    }
    return result;
  }
  return best(corners,'corner') ?? best(edges.map(([a,b]) => {
    const v=b.map((x,i)=>x-a[i]);
    const len=v.reduce((sum,x)=>sum+x*x,0);
    const t=len ? Math.max(0,Math.min(1,v.reduce((sum,x,i)=>sum+x*(point[i]-a[i]),0)/len)) : 0;
    return a.map((x,i)=>x+t*v[i]);
  }),'edge');
}
