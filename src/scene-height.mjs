export function lowestSceneY(roots) {
  let lowest = Infinity;
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const positions = mesh.geometry.getAttribute('position');
      if (!positions) return;
      const index = mesh.geometry.index;
      const matrix = mesh.matrixWorld.elements;
      const count = index?.count ?? positions.count;
      // Project actual mesh vertices onto the scene Y axis, including tilted or irregular parts.
      for (let i = 0; i < count; i++) {
        const vertex = index ? index.getX(i) : i;
        const y = matrix[1] * positions.getX(vertex) + matrix[5] * positions.getY(vertex)
          + matrix[9] * positions.getZ(vertex) + matrix[13];
        lowest = Math.min(lowest, y);
      }
    });
  }
  return lowest;
}
