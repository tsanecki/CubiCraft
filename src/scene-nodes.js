export function sceneNode(object, key, properties = {}) {
  object.userData.sceneNode = { key, ...properties };
  return object;
}

export function visibleInScene(object) {
  for (let node = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

export function hiddenSceneParts(root, omit = () => false) {
  const hidden = [];
  root.traverse((object) => {
    const node = object.userData.sceneNode;
    if (node && !object.visible && !omit(node.key)) hidden.push(node.key);
  });
  return hidden.sort();
}

export function applyHiddenSceneParts(root, hiddenParts = []) {
  const hidden = new Set(hiddenParts);
  root.traverse((object) => {
    if (hidden.has(object.userData.sceneNode?.key)) object.visible = false;
  });
}

function sceneResources(group, resources = new Set()) {
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (Array.isArray(material)) material.forEach(entry => resources.add(entry));
    else if (material) resources.add(material);
  });
  return resources;
}

export function disposeSceneObject({ group }) {
  group.removeFromParent();
  for (const resource of sceneResources(group)) resource.dispose();
}

export function removeSceneParts(root, keys) {
  if (!keys?.length) return;
  const removed = new Set(keys);
  const branches = [];
  root.traverse(object => {
    if (object !== root && removed.has(object.userData.sceneNode?.key)) branches.push(object);
  });
  detachSceneParts(root, branches);
}

export function detachSceneParts(root, branches) {
  if (!branches.length) return;
  const detached = new Set();
  for (const branch of branches) {
    branch.removeFromParent();
    sceneResources(branch, detached);
  }
  const retained = sceneResources(root);
  for (const resource of detached) {
    if (!retained.has(resource)) resource.dispose();
  }
}
