import * as THREE from 'three';

const markLayer = 3;

export function frontOpeningMark({ points, end }, opening) {
  const [[left, bottom], , [right, top]] = points;
  const midX = (left + right) / 2, midY = (bottom + top) / 2;
  const inset = Math.min(right - left, top - bottom) * 0.08;
  const x1 = left + inset, x2 = right - inset;
  const y1 = bottom + inset, y2 = top - inset;
  const paths = {
    left: [[x1, y1], [x2, midY], [x1, y2]],
    right: [[x2, y1], [x1, midY], [x2, y2]],
    up: [[x1, y2], [midX, y1], [x2, y2]],
    down: [[x1, y1], [midX, y2], [x2, y1]],
    // Diamond denotes pull-out without assuming a linear trajectory.
    pullout: [[midX, y1], [x2, midY], [midX, y2], [x1, midY], [midX, y1]]
  };
  const geometry = new THREE.BufferGeometry().setFromPoints(
    paths[opening].map(([x, y]) => new THREE.Vector3(x, y, end + 0.02))
  );
  const material = new THREE.LineDashedMaterial({ color: 0x263645, dashSize: 2.4, gapSize: 1.5, depthWrite: false });
  const mark = new THREE.Line(geometry, material);
  mark.computeLineDistances();
  mark.layers.set(markLayer);
  mark.userData.frontOpeningMark = true;
  return mark;
}

export function drawFrontOpeningMarks(renderer, scene, camera, photo) {
  const marks = [];
  const normal = new THREE.Vector3(), eye = new THREE.Vector3();
  scene.traverseVisible(mark => {
    if (!mark.userData.frontOpeningMark) return;
    normal.set(0, 0, 1).transformDirection(mark.matrixWorld);
    if (camera.isPerspectiveCamera) eye.setFromMatrixPosition(camera.matrixWorld).sub(mark.getWorldPosition(new THREE.Vector3()));
    else camera.getWorldDirection(eye).negate();
    mark.layers.set(markLayer);
    if (normal.dot(eye) <= 1e-6) mark.layers.disable(markLayer);
    mark.material.depthTest = !photo;
    marks.push(mark);
  });
  if (!marks.some(mark => mark.layers.isEnabled(markLayer))) return;
  const background = scene.background;
  const cameraMask = camera.layers.mask;
  try {
    scene.background = null;
    camera.layers.set(markLayer);
    renderer.render(scene, camera);
  } finally {
    scene.background = background;
    camera.layers.mask = cameraMask;
  }
}
