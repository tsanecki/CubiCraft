import { wallMaterial } from './material-data.mjs';

export const materialType = 'application/x-cubicraft-material';

export function acceptsMaterial(object, record) {
  return object.userData.sceneNode?.wallId ? wallMaterial(record.category) : record.category !== 'walls';
}

export function inheritedMaterial(object) {
  for (let node = object; node; node = node.parent) {
    if (node.userData.glazing) return null;
    if (node.userData.materialId) return node.userData.materialId;
    if (node.userData.sceneNode?.wallOpeningId) break;
  }
  return null;
}

export function assignMaterial(object, id) {
  // A new coat covers the whole branch, including currently hidden parts.
  // Removing just this override leaves independently assigned children intact.
  if (!id) {
    delete object.userData.materialId;
    return;
  }
  object.traverse(child => {
    // Frames have their own finish, independent of the surrounding wall.
    if (!child.userData.sceneNode?.wallOpeningId) delete child.userData.materialId;
  });
  object.userData.materialId = id;
}

export function assignments(root) {
  const entries = [];
  root?.traverse(({ userData: { sceneNode, materialId } }) => {
    if (sceneNode && materialId) entries.push([sceneNode.key, materialId]);
  });
  return entries.length ? { materials: Object.fromEntries(entries) } : {};
}

export function restoreMaterials(root, materials = {}) {
  root.traverse(({ userData }) => {
    const key = userData.sceneNode?.key;
    if (key && Object.hasOwn(materials, key)) userData.materialId = materials[key];
  });
}
