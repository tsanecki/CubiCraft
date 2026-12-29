export function lowestSceneY(roots) {
  return lowestMeshProjection(roots, { x: 0, y: 1, z: 0 });
}

export function lowestMeshProjection(roots, axis) {
  let lowest = Infinity;
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.getAttribute('position');
      if (!positions) return;
      const index = mesh.geometry.index;
      const matrix = mesh.matrixWorld.elements;
      const x = axis.x * matrix[0] + axis.y * matrix[1] + axis.z * matrix[2];
      const y = axis.x * matrix[4] + axis.y * matrix[5] + axis.z * matrix[6];
      const z = axis.x * matrix[8] + axis.y * matrix[9] + axis.z * matrix[10];
      const origin = axis.x * matrix[12] + axis.y * matrix[13] + axis.z * matrix[14];
      const count = index?.count ?? positions.count;
      // Project actual mesh vertices, including tilted or irregular parts.
      for (let i = 0; i < count; i++) {
        const vertex = index ? index.getX(i) : i;
        const projection = x * positions.getX(vertex) + y * positions.getY(vertex) + z * positions.getZ(vertex) + origin;
        lowest = Math.min(lowest, projection);
      }
    });
  }
  return lowest;
}
