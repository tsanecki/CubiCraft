export const defaultLengthUnit = 'mm';
const exponents = { mm: 1, cm: 0, m: -2 };

export const isLengthUnit = unit => typeof unit === 'string' && Object.hasOwn(exponents, unit);

export function convertLength(value, from, to) {
  if (!Number.isFinite(value) || from === to) return value;
  // Shift the decimal exponent so catalogue values and boundary dimensions
  // round-trip without errors from multiplying by a binary approximation of 0.01.
  const [digits, exponent = '0'] = String(value).split('e');
  return Number(digits + 'e' + (Number(exponent) + exponents[to] - exponents[from]));
}

// One tick is 0.1 mm. Convert to integer ticks before doing length arithmetic.
// Unitless quantities, directions and intermediate 3D geometry keep full precision.
const ticksPerUnit = { mm: 10, cm: 100, m: 10000 };
export const lengthDigits = Object.freeze({ mm: 1, cm: 2, m: 4 });

export function lengthTicks(value, unit = 'cm') {
  const magnitude = Math.abs(value) * ticksPerUnit[unit];
  // Compensate for binary representation at decimal half steps, also for negative values.
  const ticks = Math.round(magnitude + magnitude * Number.EPSILON);
  return ticks === 0 ? 0 : value < 0 ? -ticks : ticks;
}

export function fromLengthTicks(ticks, unit = 'cm') {
  return ticks / ticksPerUnit[unit];
}

export function fixedLength(value, from = 'cm', to = from) {
  // Lists may contain '*' and empty fields. Leave invalid data for validation.
  if (!Number.isFinite(value)) return value;
  return fromLengthTicks(lengthTicks(value, from), to);
}

export function addLengths(a, b) {
  return fromLengthTicks(lengthTicks(a) + lengthTicks(b));
}

// Round shared joints once so that consecutive parts always add up to the total.
export function fixedSegments(values, from = 'cm', to = from) {
  let total = 0, previous = 0;
  return values.map(value => {
    total += value;
    const end = lengthTicks(total, from);
    const length = fromLengthTicks(end - previous, to);
    previous = end;
    return length;
  });
}
