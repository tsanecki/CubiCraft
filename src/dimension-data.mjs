import { fixedLength, lengthDigits } from './length-units.mjs';
export const dimensionDefaults = Object.freeze({
  unit: 'mm', showUnit: true, line: 'solid', extension: 'solid', width: 1.5, tip: 'filled', font: 14, side: 'above'
});

export const dimensionLabelLimit = 120;

export function validStyle(style) {
  return ['mm', 'cm', 'm'].includes(style?.unit)
    && (!Object.hasOwn(style, 'showUnit') || typeof style.showUnit === 'boolean')
    && ['solid', 'dash', 'dot', 'chain'].includes(style.line)
    && (!Object.hasOwn(style, 'extension') || ['solid', 'dash', 'dot', 'chain'].includes(style.extension))
    && ['filled', 'open', 'slash', 'circle', 'none'].includes(style.tip)
    && ['above', 'below'].includes(style.side)
    && typeof style.width === 'number' && Number.isInteger(style.width * 2) && style.width >= 0.5 && style.width <= 6
    && Number.isInteger(style.font) && style.font >= 8 && style.font <= 40;
}

function axialDistance(a, b, axis) {
  return axis.reduce((distance, component, i) => distance + component * (b[i] - a[i]), 0);
}

export function angleRadians({ a, b, angle: { vertex } }) {
  const [x, y, z] = a.map((value, i) => value - vertex[i]);
  const [u, v, w] = b.map((value, i) => value - vertex[i]);
  return Math.atan2(Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u), x * u + y * v + z * w);
}

export function validAngleArm(vertex, point) {
  return Math.hypot(...point.map((value, i) => value - vertex[i])) >= 0.001;
}

export function dimensionEnd({ a, b, axis }) {
  if (!axis) return b;
  const distance = axialDistance(a, b, axis);
  return a.map((value, i) => value + distance * axis[i]);
}

export function lengthCm({ a, b, axis }) {
  if (axis) return Math.abs(axialDistance(a, b, axis));
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function validDimension(item) {
  const validPoint = p => Array.isArray(p) && p.length === 3
    && Array.from(p).every(x => Number.isFinite(x) && Math.abs(x) <= 100000);
  if (item?.type !== 'dimension') return false;
  const styled = Object.hasOwn(item, 'style');
  const shifted = Object.hasOwn(item, 'offsetCm');
  const overridden = Object.hasOwn(item, 'labelOverride');
  const axial = Object.hasOwn(item, 'axis');
  const angular = Object.hasOwn(item, 'angle');
  return Object.keys(item).length === (styled ? 5 : 3) + Number(shifted) + Number(overridden) + Number(axial) + Number(angular)
    && (!shifted || (styled && Number.isFinite(item.offsetCm) && Math.abs(item.offsetCm) <= 100000))
    && (!overridden || (styled && validDimensionOverride(item.labelOverride)))
    && (!axial || (styled && validPoint(item.axis) && Math.abs(Math.hypot(...item.axis) - 1) <= 1e-6))
    && (!styled || (validNamedStyle(item.style) && (item.view === null
      || (Number.isInteger(item.view) && item.view >= 1 && item.view <= 4))))
    && validPoint(item.a) && validPoint(item.b)
    && (angular ? (styled && !shifted && !axial && item.angle !== null && typeof item.angle === 'object'
      && !Array.isArray(item.angle) && Object.keys(item.angle).length === 2
      && validPoint(item.angle.vertex) && typeof item.angle.exterior === 'boolean'
      && validAngleArm(item.angle.vertex, item.a) && validAngleArm(item.angle.vertex, item.b))
      : lengthCm(item) >= 0.001);
}

export function validDimensionOverride(text) {
  return typeof text === 'string' && text.length > 0 && text.length <= dimensionLabelLimit
    && text === text.trim() && !/[\x00-\x1f\x7f]/.test(text);
}

const formats = new Map(Object.entries(lengthDigits).map(([unit, digits]) =>
  [unit, new Intl.NumberFormat('pl-PL', { maximumFractionDigits: digits })]));
const degreeFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });

export function dimensionLabel(item, unit, showUnit = true) {
  if (item.angle) {
    const degrees = angleRadians(item) * 180 / Math.PI;
    return degreeFormat.format(item.angle.exterior ? 360 - degrees : degrees) + (showUnit ? '°' : '');
  }
  const value = fixedLength(lengthCm(item), 'cm', unit);
  const formatted = formats.get(unit).format(value);
  return showUnit ? formatted + ' ' + unit : formatted;
}

export function dimensionDisplayLabel(item, style = item.style) {
  return item.labelOverride ?? dimensionLabel(item, style.unit, style.showUnit);
}

export function validNamedStyle(style) {
  return validStyle(style) && typeof style.name === 'string' && style.name.trim() === style.name
    && style.name.length > 0 && style.name.length <= 48 && !/[\x00-\x1f]/.test(style.name)
    && Object.keys(style).length === 7 + Number(Object.hasOwn(style, 'extension'))
      + Number(Object.hasOwn(style, 'showUnit'));
}

export function initialStyles(legacy) {
  const standard = { ...dimensionDefaults, name: 'Standardowy' };
  if (validStyle(legacy)) {
    for (const key of Object.keys(dimensionDefaults)) standard[key] = legacy[key] ?? dimensionDefaults[key];
  }
  return [
    standard,
    { ...dimensionDefaults, name: 'Architektoniczny', tip: 'slash', width: 1, font: 16, unit: 'cm' },
    { ...dimensionDefaults, name: 'Pomocniczy', tip: 'open', line: 'dash', side: 'below', font: 12, width: 1 }
  ];
}

export function dimensionInView(item, number) {
  return item.view == null || item.view === number;
}

export function makeDimension(a, b, style, view) {
  const snapshot = { ...style };
  // The default label is already represented by earlier CUBI versions.
  if (snapshot.showUnit === true) delete snapshot.showUnit;
  return { type: 'dimension', a, b, style: snapshot, view };
}

export function makeAngle(vertex, a, b, style, view, exterior) {
  return { ...makeDimension(a, b, style, view), angle: { vertex, exterior } };
}
