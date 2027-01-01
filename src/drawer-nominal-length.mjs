// All nominal runner lengths are catalogue values in mm, not scene units.
export const automaticNominalLength = 'auto';

export function selectNominalLength(lengths, requested) {
  if (requested === automaticNominalLength) return lengths.at(-1) ?? null;
  return lengths.includes(requested) ? requested : null;
}

export function isAutomaticDrawer(item) {
  return item?.nominalLength === automaticNominalLength
    && ['tandem', 'movento', 'antaro', 'ballBearing'].includes(item.type);
}
