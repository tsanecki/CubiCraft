import { lengthUnit } from './display-units.js';
import { dimensionDisplayLabel } from './dimension-data.mjs';

export function svgNode(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const dash = { solid: 'none', dash: '9 6', dot: '0.1 6', chain: '12 5 1 5' };

export function drawDimension(layer, a, b, item, style, { highlight = false, shift = 0, zoom = 1, unit = lengthUnit() } = {}) {
  if (!a || !b) return;
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (distance < 0.5) return;
  const color = highlight ? '#70f5d0' : '#ffd283';
  const lines = [];
  // Offset before making the text upright: the sign follows the picked A → B.
  if (Math.abs(shift) >= 0.5) {
    const dx = (a.y - b.y) / distance;
    const dy = (b.x - a.x) / distance;
    const extension = style.extension ?? 'solid';
    const dotted = extension === 'dot';
    // Keep guide dots legible when the selected stroke is thin.
    const guideWidth = Math.max(dotted ? 1.5 : 0.75, style.width * 0.66);
    const guide = svgNode('g', {
      class: 'dimension-extensions', stroke: color,
      'stroke-width': guideWidth, 'stroke-linecap': 'round',
      'stroke-dasharray': dotted ? '1 6' : dash[extension]
    });
    function move(p) {
      const x = p.x + dx * shift, y = p.y + dy * shift;
      const overrun = Math.sign(shift) * 4;
      const line = svgNode('line', {
        x1: p.x, y1: p.y, x2: x + dx * overrun, y2: y + dy * overrun
      });
      guide.append(line);
      lines.push(line);
      return { x, y };
    }
    a = move(a);
    b = move(b);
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
  for (const end of [false, true]) {
    const tip = svgNode('g', { transform: end ? 'translate(' + distance + ' 0) rotate(180)' : '' });
    if (style.tip === 'circle') tip.append(svgNode('circle', { r: 2 + style.width / 2, fill: color }));
    if (style.tip === 'slash') tip.append(svgNode('path', { d: 'M-4 6 L4 -6' }));
    if (style.tip === 'filled' || style.tip === 'open') {
      const filled = style.tip === 'filled';
      tip.append(svgNode('path', {
        d: 'M' + size + ' ' + (-size / 2) + ' L0 0 L' + size + ' ' + size / 2 + (filled ? ' Z' : ''),
        fill: filled ? color : 'none'
      }));
    }
    group.append(tip);
  }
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
  const label = svgNode('text', {
    x: distance / 2, y: offset,
    'font-size': fontSize, 'font-weight': 600, 'text-anchor': 'middle', 'dominant-baseline': 'central',
    'paint-order': 'stroke', stroke: '#111827', 'stroke-width': 3.5 * zoom, fill: color
  });
  label.textContent = text;
  group.append(label);
  layer.append(group);
  return { label, lines };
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
    ?? drawings.findLast(drawing => drawing.lines.some(hitsLine))?.item;
}
