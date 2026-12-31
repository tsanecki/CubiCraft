export const boardAxes = Object.freeze({ x: ['y', 'z'], y: ['x', 'z'], z: ['x', 'y'] });

export function boardGrainAxes({ axis, key, grainRotated }) {
  if (!Object.hasOwn(boardAxes, axis)) throw new Error('Nieznana oś grubości płyty.');
  const axes = boardAxes[axis];
  // Fronts and backs normally run vertically. Plinths and horizontal
  // boards run along X, as do the vertical rails that span the cabinet.
  const alongSecond = axis === 'z' && !/^(?:segments\/|body\/(?:top|bottom)\/)/.test(key);
  return alongSecond !== Boolean(grainRotated) ? [axes[1], axes[0]] : axes;
}

const boardKeys = {
  cabinet: /^(?:body|fronts|interior)(?:\/[a-z0-9]+)+$/,
  basicBoard: /^panel$/,
  countertop: /^board$/,
  plinth: /^segments\/\d+$/
};

export function validGrainRotation({ type, rotatedGrain }) {
  return Object.hasOwn(boardKeys, type) && Array.isArray(rotatedGrain) && rotatedGrain.length > 0
    && new Set(rotatedGrain).size === rotatedGrain.length
    && Array.from(rotatedGrain).every(key => typeof key === 'string' && boardKeys[type].test(key));
}

export function withGrainRotation(data, key, rotated) {
  const { rotatedGrain = [], ...updated } = data;
  const keys = new Set(rotatedGrain);
  if (rotated) keys.add(key);
  else keys.delete(key);
  return keys.size ? { ...updated, rotatedGrain: [...keys].sort() } : updated;
}
