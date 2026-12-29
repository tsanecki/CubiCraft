import { lengthUnit } from './display-units.js';
import { dimensionDisplayLabel } from './dimension-data.mjs';

export function svgNode(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const dash = { solid: 'none', dash: '9 6', dot: '0.1 6', chain: '12 5 1 5' };

function drawTip(group, style, size, transform, color) {
  const tip = svgNode('g', { transform });
  if (style.tip === 'circle') tip.append(svgNode('circle', { r: 2 + style.width / 2, fill: color }));
  if (style.tip === 'slash') tip.append(svgNode('path', { d: 'M-4 6 L4 -6' }));
  if (style.tip === 'filled' || style.tip === 'open') {
    tip.append(svgNode('path', {
      d: 'M' + size + ' ' + (-size / 2) + ' L0 0 L' + size + ' ' + size / 2 + (style.tip === 'filled' ? ' Z' : ''),
      fill: style.tip === 'filled' ? color : 'none'
    }));
  }
  group.append(tip);
}

function dimensionText(x, y, text, fontSize, zoom, color) {
  const label = svgNode('text', {
    x, y, 'font-size': fontSize, 'font-weight': 600, 'text-anchor': 'middle', 'dominant-baseline': 'central',
    'paint-order': 'stroke', stroke: '#111827', 'stroke-width': 3.5 * zoom, fill: color
  });
  label.textContent = text;
  return label;
}

export function drawDimension(layer, a, b, item, style,
  { anchors = [a, b], highlight = false, shift = 0, zoom = 1, unit = lengthUnit() } = {}) {
  if (!a || !b) return;
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (distance < 0.5) return;
  const color = highlight ? '#70f5d0' : '#ffd283';
  const lines = [];
  // Use the picked A → B direction for the offset, then orient the label.
  if (Math.abs(shift) < 0.5) shift = 0;
  const dx = (a.y - b.y) / distance * shift;
  const dy = (b.x - a.x) / distance * shift;
  [a, b] = [a, b].map(p => ({ x: p.x + dx, y: p.y + dy }));
  const extensions = [a, b].map((point, i) => {
    const anchor = anchors[i];
    return { point, anchor, length: Math.hypot(point.x - anchor.x, point.y - anchor.y) };
  }).filter(({ length }) => length >= 0.5);
  if (extensions.length) {
    const extension = style.extension ?? 'solid';
    const dotted = extension === 'dot';
    // Keep guide dots legible when the selected stroke is thin.
    const guideWidth = Math.max(dotted ? 1.5 : 0.75, style.width * 0.66);
    const guide = svgNode('g', {
      class: 'dimension-extensions', stroke: color,
      'stroke-width': guideWidth, 'stroke-linecap': 'round',
      'stroke-dasharray': dotted ? '1 6' : dash[extension]
    });
    for (const { point, anchor, length } of extensions) {
      const line = svgNode('line', {
        x1: anchor.x, y1: anchor.y,
        x2: point.x + (point.x - anchor.x) * 4 / length,
        y2: point.y + (point.y - anchor.y) * 4 / length
      });
      guide.append(line);
      lines.push(line);
    }
    layer.append(guide);
  }
  // Orient text left to right, regardless of the order in which points were picked.
  if (b.x < a.x || (b.x === a.x && b.y > a.y)) [a, b] = [b, a];
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const group = svgNode('g', {
    transform: 'translate(' + a.x + ' ' + a.y + ') rotate(' + angle + ')',
    stroke: color, 'stroke-width': style.width, 'stroke-linecap': 'round',
    'stroke-linejoin': 'round', fill: 'none'
  });
  const line = svgNode('line', { x2: distance, 'stroke-dasharray': dash[style.line] });
  group.append(line);
  lines.push(line);
  const size = Math.min(7 + style.width, distance / 3);
  drawTip(group, style, size, '', color);
  drawTip(group, style, size, 'translate(' + distance + ' 0) rotate(180)', color);
  const text = dimensionDisplayLabel(item, { ...style, unit });
  const fontSize = style.font * zoom;
  let offset = (style.side === 'above' ? -1 : 1) * (fontSize * 0.65 + style.width + 3);
  // A small pane may leave less than a line of text between the edge and
  // the measured points. Prefer the chosen side whenever it fits.
  const svg = layer.ownerSVGElement;
  if (svg) {
    const cos = (b.x - a.x) / distance, sin = (b.y - a.y) / distance;
    const halfWidth = fontSize * text.length * 0.3;
    const halfHeight = fontSize * 0.6;
    const dx = Math.abs(cos) * halfWidth + Math.abs(sin) * halfHeight;
    const dy = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight;
    const fits = shift => {
      const x = (a.x + b.x) / 2 - sin * shift;
      const y = (a.y + b.y) / 2 + cos * shift;
      return x >= dx && x <= svg.clientWidth - dx && y >= dy && y <= svg.clientHeight - dy;
    };
    if (!fits(offset) && fits(-offset)) offset = -offset;
  }
  const label = dimensionText(distance / 2, offset, text, fontSize, zoom, color);
  group.append(label);
  layer.append(group);
  return { label, lines };
}

export function drawAngle(layer, { center, arc, arms }, item, { highlight, zoom, unit = lengthUnit() }) {
  const style = item.style;
  const color = highlight ? '#70f5d0' : '#ffd283';
  const group = svgNode('g', { class: 'dimension-angle', stroke: color, fill: 'none',
    'stroke-width': style.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const lines = arms.map(point => svgNode('line', {
    x1: center.x, y1: center.y, x2: point.x, y2: point.y,
    'stroke-width': Math.max(0.75, style.width * 0.66), 'stroke-dasharray': dash[style.extension ?? 'solid']
  }));
  group.append(...lines);

  const points = arc.map(({ x, y }) => x + ',' + y).join(' ');
  group.append(svgNode('polyline', { points, 'stroke-dasharray': dash[style.line] }));
  const curve = svgNode('polyline', { points, stroke: 'transparent', 'stroke-width': 12 });
  group.append(curve);
  const mid = arc[Math.floor(arc.length / 2)];
  const span = Math.hypot(arc[0].x - mid.x, arc[0].y - mid.y);
  if (span >= 2) {
    const size = Math.min(7 + style.width, span / 2);
    for (const [end, near] of [[arc[0], arc[1]], [arc.at(-1), arc.at(-2)]]) {
      const bearing = Math.atan2(near.y - end.y, near.x - end.x) * 180 / Math.PI;
      drawTip(group, style, size, 'translate(' + end.x + ' ' + end.y + ') rotate(' + bearing + ')', color);
    }
  }
  const radial = Math.hypot(mid.x - center.x, mid.y - center.y) || 1;
  const fontSize = style.font * zoom;
  const offset = (fontSize * 0.65 + style.width + 3) * (style.side === 'above' ? 1 : -1);
  const label = dimensionText(mid.x + (mid.x - center.x) * offset / radial,
    mid.y + (mid.y - center.y) * offset / radial, dimensionDisplayLabel(item, { ...style, unit }),
    fontSize, zoom, color);
  group.append(label);
  layer.append(group);
  return { label, lines: [], curve };
}

export function dimensionAt(drawings, clientX, clientY) {
  const pointer = new DOMPoint(clientX, clientY);
  const localPoint = node => {
    const matrix = node.getScreenCTM();
    return matrix && pointer.matrixTransform(matrix.inverse());
  };
  const slop = 6;

  function hitsLabel(label) {
    const point = localPoint(label);
    if (!point) return false;
    const { x, y, width, height } = label.getBBox();
    return point.x >= x - slop && point.x <= x + width + slop
      && point.y >= y - slop && point.y <= y + height + slop;
  }

  function hitsCurve(curve) {
    if (!curve) return false;
    const point = localPoint(curve);
    return point && curve.isPointInStroke(point);
  }

  function hitsLine(line) {
    const point = localPoint(line);
    if (!point) return false;
    const x = line.x1.baseVal.value, y = line.y1.baseVal.value;
    const dx = line.x2.baseVal.value - x, dy = line.y2.baseVal.value - y;
    const fraction = ((point.x - x) * dx + (point.y - y) * dy) / (dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, fraction));
    return Math.hypot(point.x - x - t * dx, point.y - y - t * dy) <= slop;
  }

  // Match the topmost label before considering lines crossing it.
  return drawings.findLast(drawing => hitsLabel(drawing.label))?.item
    ?? drawings.findLast(drawing => drawing.lines.some(hitsLine) || hitsCurve(drawing.curve))?.item;
}
