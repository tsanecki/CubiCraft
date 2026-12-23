// Cross-section in local [z, y]. Front = +Z; back remains square.
// Independent quarter circles can meet or leave a straight front segment.
export function countertopProfile({ depth, thickness, topRadius, bottomRadius }, segments = 16) {
  const back = -depth / 2;
  const front = depth / 2;
  const h = thickness;
  if (!topRadius && !bottomRadius) return [[back, 0], [front, 0], [front, h], [back, h]];
  const points = [[back, 0]];
  const append = (z, y) => {
    const [lastZ, lastY] = points.at(-1);
    if (Math.hypot(z - lastZ, y - lastY) > 1e-12) points.push([z, y]);
  };
  for (let i = 0; i <= segments; i++) {
    const a = -Math.PI / 2 + i * Math.PI / (2 * segments);
    append(i === 0 ? front - bottomRadius : i === segments ? front : front - bottomRadius + bottomRadius * Math.cos(a),
      i === 0 ? 0 : i === segments ? bottomRadius : bottomRadius + bottomRadius * Math.sin(a));
  }
  for (let i = 0; i <= segments; i++) {
    const a = i * Math.PI / (2 * segments);
    append(i === 0 ? front : i === segments ? front - topRadius : front - topRadius + topRadius * Math.cos(a),
      i === 0 ? h - topRadius : i === segments ? h : h - topRadius + topRadius * Math.sin(a));
  }
  append(back, h);
  return points;
}
