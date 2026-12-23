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

export function disposeSceneObject({ group }) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (material) resources.add(material);
  });
  for (const resource of resources) resource.dispose();
}
