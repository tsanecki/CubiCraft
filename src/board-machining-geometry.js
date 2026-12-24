import * as THREE from 'three';
import clipping from 'polygon-clipping';
import { boardMachining } from './board-machining.mjs';

export function machinedBoardGeometry(dimensions, operations) {
  const { layers, error } = boardMachining(dimensions, operations);
  if (error) throw new Error(error);
  const { length, width, thickness } = dimensions;
  const positions = [], uvs = [];

  function vertex([x, z], y, uv) {
    positions.push(x - length / 2, y - thickness / 2, z - width / 2);
    uvs.push(...uv);
  }

  function horizontal(polygons, y, top) {
    for (const [outer, ...holes] of polygons) {
      const vectors = ring => ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z));
      const contour = vectors(outer), inner = holes.map(vectors);
      const points = [contour, ...inner].flat();
      for (const triangle of THREE.ShapeUtils.triangulateShape(contour, inner)) {
        const [a, b, c] = triangle.map(index => points[index]);
        const up = (b.y - a.y) * (c.x - a.x) > (b.x - a.x) * (c.y - a.y);
        for (const { x, y: z } of up === top ? [a, b, c] : [a, c, b]) vertex([x, z], y, [x, z]);
      }
    }
  }

  for (const { from, to, solid } of layers) {
    for (const polygon of solid) {
      for (const ring of polygon) {
        for (let i = 1; i < ring.length; i++) {
          const a = ring[i - 1], b = ring[i];
          const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const a0 = [a, from, [0, from]], a1 = [a, to, [0, to]];
          const b0 = [b, from, [distance, from]], b1 = [b, to, [distance, to]];
          for (const entry of [a0, a1, b0, b0, a1, b1]) vertex(...entry);
        }
      }
    }
  }

  // At a change of depth, cap only the areas exposed on one side of the interface.
  const exposed = (side, neighbor) => side.length && neighbor.length ? clipping.difference(side, neighbor) : side;
  for (let i = 0; i <= layers.length; i++) {
    const below = layers[i - 1]?.solid ?? [], above = layers[i]?.solid ?? [];
    const y = layers[i]?.from ?? thickness;
    horizontal(exposed(below, above), y, true);
    horizontal(exposed(above, below), y, false);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
