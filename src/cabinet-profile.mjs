function sideCorner(joint, thickness, height) {
  if (!height || joint === 'side') return [[0, 0], [thickness, 0]];
  if (joint === 'panel') return [[0, height], [thickness, height]];
  if (height >= thickness) return [[0, 0], [thickness, thickness]];
  return [[0, 0], [height, height], [thickness, height]];
}

function panelCorner(joint, thickness, height) {
  if (joint === 'side') return [[thickness, 0], [thickness, height]];
  if (joint === 'panel') return [[0, 0], [0, height]];
  if (height <= thickness) return [[0, 0], [height, height]];
  return [[0, 0], [thickness, thickness], [thickness, height]];
}

export function sideProfile(width, bodyTop, bodyBottom, thickness, heights, joints, side, toFloor) {
  const left = side === 'Left';
  const outerX = left ? -width / 2 : width / 2;
  const sign = left ? 1 : -1;
  const top = sideCorner(joints['top' + side], thickness, heights.top)
    .map(([u, v]) => [outerX + sign * u, bodyTop - v]);
  const bottom = sideCorner(joints['bottom' + side], thickness, heights.bottom)
    .map(([u, v]) => [outerX + sign * u, toFloor ? 0 : bodyBottom + v]);
  return [...top, ...bottom.reverse()];
}

export function panelProfile(width, y, thickness, height, joints, end, rightThickness = thickness) {
  const sign = end === 'top' ? -1 : 1;
  const left = panelCorner(joints[end + 'Left'], thickness, height)
    .map(([u, v]) => [-width / 2 + u, y + sign * v]);
  const right = panelCorner(joints[end + 'Right'], rightThickness, height)
    .map(([u, v]) => [width / 2 - u, y + sign * v]);
  return [...left, ...right.reverse()];
}
