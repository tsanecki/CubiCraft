// Stored lengths are centimetres; the shelf editor displays millimetres.
export const defaultShelfSideClearance = 0.1;

export function shelfWidth(bounds, sideClearance = 0) {
  const width = bounds.right - bounds.left;
  if (!Number.isFinite(width) || !Number.isFinite(sideClearance) || sideClearance < 0) return null;
  const remaining = width - 2 * sideClearance;
  return remaining > 1e-8 ? remaining : null;
}

// Existing shelves keep their original width. Preserve divisions and drawer data.
export function upgradeShelfClearance(items) {
  if (!Array.isArray(items)) return items;
  return items.map(item => {
    if (item?.type === 'shelves' && !Object.hasOwn(item, 'sideClearance')) {
      return { ...item, sideClearance: 0 };
    }
    if (item?.type === 'division' && Array.isArray(item.cells)) {
      return { ...item, cells: item.cells.map(upgradeShelfClearance) };
    }
    return item;
  });
}
