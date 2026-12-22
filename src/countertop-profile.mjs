// Cross-section in local [z, y]. Front = +Z; back remains square.
// Two quarter circles share R and leave a vertical segment between them.
export function countertopProfile({ depth, thickness, frontRadius }, segments = 16) {
  const back = -depth / 2;
  const front = depth / 2;
  const h = thickness;
  const r = frontRadius;
  if (r === 0) return [[back, 0], [front, 0], [front, h], [back, h]];
  const points = [[back, 0]];
  const append = (z, y) => {
    const [lastZ, lastY] = points.at(-1);
    if (Math.hypot(z - lastZ, y - lastY) > 1e-12) points.push([z, y]);
  };
  for (let i = 0; i <= segments; i++) {
    const a = -Math.PI / 2 + i * Math.PI / (2 * segments);
    append(i === 0 ? front - r : i === segments ? front : front - r + r * Math.cos(a),
      i === 0 ? 0 : i === segments ? r : r + r * Math.sin(a));
  }
  for (let i = 0; i <= segments; i++) {
    const a = i * Math.PI / (2 * segments);
    append(i === 0 ? front : i === segments ? front - r : front - r + r * Math.cos(a),
      i === 0 ? h - r : i === segments ? h : h - r + r * Math.sin(a));
  }
  append(back, h);
  return points;
}
