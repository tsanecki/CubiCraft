import * as THREE from 'three';
import { visibleInScene } from './scene-nodes.js';

// Separate, non-pickable editor annotations. Never attach these to a cabinet:
// they must not enter project bounds, the object tree, exports or the photo view.
export function interiorOutlinePositions(root) {
  const positions = [];
  if (!visibleInScene(root)) return positions;
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const local = new THREE.Matrix4();
  const transformed = new THREE.Box3();
  root.traverseVisible(node => {
    if (!node.userData.interiorOutline) return;
    const box = new THREE.Box3();
    node.traverseVisible(mesh => {
      if (!mesh.isMesh || !mesh.geometry) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox.isEmpty()) return;
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      box.union(transformed.copy(mesh.geometry.boundingBox).applyMatrix4(local));
    });
    if (box.isEmpty()) return;
    const { min, max } = box;
    const corners = Array.from({ length: 8 }, (_, i) => [
      i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z
    ]);
    // Twelve edges per equipment item; omit drilling, fittings and tessellation.
    for (let i = 0; i < 8; i++) {
      for (const bit of [1, 2, 4]) {
        if (!(i & bit)) positions.push(...corners[i], ...corners[i | bit]);
      }
    }
  });
  return positions;
}

export function createInteriorSelectionOutlines(annotations) {
  const material = new THREE.LineDashedMaterial({
    color: 0x9bc7ef, linewidth: 1, transparent: true, opacity: 0.55,
    depthTest: false, depthWrite: false, toneMapped: false,
    dashSize: 1.4, gapSize: 1.0
  });
  const overlays = new Map();

  function sync() {
    let changed = false;
    for (const [root, line] of overlays) {
      const visible = Boolean(root.parent) && visibleInScene(root);
      if (line.visible !== visible) { line.visible = visible; changed = true; }
      if (!visible) continue;
      root.updateWorldMatrix(true, false);
      if (!line.matrix.equals(root.matrixWorld)) {
        line.matrix.copy(root.matrixWorld);
        line.matrixWorldNeedsUpdate = true;
        changed = true;
      }
    }
    return changed;
  }

  function setCabinets(roots) {
    // Rebuild on selection, visibility or equipment changes. Transforms also
    // follow the cabinet every animation frame, without rebuilding geometry.
    for (const line of overlays.values()) {
      line.removeFromParent();
      line.geometry.dispose();
    }
    overlays.clear();
    for (const root of new Set(roots)) {
      const positions = interiorOutlinePositions(root);
      if (!positions.length) continue;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      const line = new THREE.LineSegments(geometry, material);
      line.computeLineDistances();
      line.matrixAutoUpdate = false;
      line.matrix.copy(root.matrixWorld);
      line.matrixWorldNeedsUpdate = true;
      line.renderOrder = 9;
      annotations.add(line);
      overlays.set(root, line);
    }
    sync();
  }

  return { setCabinets, sync };
}
