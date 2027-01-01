import { formatSize } from './display-units.js';

const ns = 'http://www.w3.org/2000/svg';
function shape(tag, attrs = {}, text) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

// A depth division is shown from the side, front at the left. Other divisions
// are shown from the front. Coordinates stay in cabinet-local cm.
export function projectDivisionBounds(bounds, axis) {
  return axis === 'depth'
    ? { left: -bounds.front, right: -bounds.rear, top: bounds.top, bottom: bounds.bottom }
    : { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom };
}

export function createDivisionPreview(host, onSelect) {
  const svg = shape('svg', { viewBox: '0 0 360 270', class: 'division-preview-svg', role: 'group',
    'aria-label': 'Klikalny podgląd podziału' });
  const caption = document.createElement('p');
  caption.className = 'division-preview-caption';
  host.replaceChildren(svg, caption);
  let groups = [];
  function select(index) {
    for (const [i, group] of groups.entries()) group.setAttribute('aria-pressed', String(i === index));
  }
  function render({ bounds, parts, axis, selected, labels, occupied, shortLabel = () => '', nested = () => [] }) {
    const focused = svg.contains(document.activeElement) ? document.activeElement.dataset.index : null;
    groups = [];
    svg.replaceChildren();
    caption.textContent = (axis === 'depth' ? 'Widok z boku · przód po lewej' : 'Widok od frontu') + ' · kliknij, aby wybrać pole';
    if (!bounds || !parts?.length) {
      svg.append(shape('text', { x: 180, y: 135, 'text-anchor': 'middle', class: 'division-preview-text' }, 'Nieprawidłowy podział'));
      return;
    }
    const projected = [bounds, ...parts].map(part => projectDivisionBounds(part, axis));
    const [outline, ...rects] = projected;
    const left = Math.min(...projected.map(p => p.left)), right = Math.max(...projected.map(p => p.right));
    const bottom = Math.min(...projected.map(p => p.bottom)), top = Math.max(...projected.map(p => p.top));
    if (![left,right,bottom,top].every(Number.isFinite) || right <= left || top <= bottom) return;
    const scale = Math.min(328 / (right - left), 238 / (top - bottom));
    const x = value => 180 + (value - (left + right) / 2) * scale;
    const y = value => 135 - (value - (bottom + top) / 2) * scale;
    const rect = (p, cls) => shape('rect', { x: x(p.left), y: y(p.top), width: (p.right-p.left)*scale,
      height: (p.top-p.bottom)*scale, class: cls });
    svg.append(rect(outline, 'division-preview-outline'));
    // The dropdown also supports extremely narrow cells and invalid layouts.
    rects.forEach((p, index) => {
      const label = labels(index);
      const dimensions = formatSize([p.right-p.left, p.top-p.bottom]);
      const group = shape('g', { role: 'button', tabindex: '0', 'data-index': index,
        'aria-label': label + ' · ' + dimensions, 'aria-pressed': String(index === selected), class: 'division-preview-cell' });
      group.append(shape('title', {}, label + ' · ' + dimensions), rect(p, occupied(index) ? 'occupied' : 'empty'));
      for (const sub of nested(index)) {
        const q = projectDivisionBounds(sub, axis);
        group.append(rect(q, 'division-preview-nested'));
      }
      const w = (p.right-p.left)*scale, h = (p.top-p.bottom)*scale;
      const detail = shortLabel(index);
      const showDetail = detail && h >= 38 && w >= 14 + detail.length * 7;
      const text = (value, offset) => shape('text', { x: x((p.left+p.right)/2), y: y((p.top+p.bottom)/2) + offset,
        'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'division-preview-text' }, value);
      if (w >= 18 && h >= 16) group.append(text(String(index+1), showDetail ? -8 : 0));
      if (showDetail) group.append(text(detail, 8));
      group.addEventListener('click', () => onSelect(index));
      group.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(index); }
      });
      groups.push(group);
      svg.append(group);
    });
    if (focused !== null) groups[Number(focused)]?.focus();
  }
  return { render, select };
}
