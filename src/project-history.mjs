export const defaultHistoryDepth = 20;
export const validHistoryDepth = value => Number.isSafeInteger(value) && value >= 0;

export function createProjectHistory(initial, depth = defaultHistoryDepth) {
  let states = [initial];
  let index = 0;

  function trim() {
    const before = Math.min(depth, index);
    const after = Math.min(depth - before, states.length - index - 1);
    states = states.slice(index - before, index + after + 1);
    index = before;
  }

  return {
    get depth() { return depth; },
    get canUndo() { return index > 0; },
    get canRedo() { return index < states.length - 1; },
    setDepth(value) {
      if (!validHistoryDepth(value)) return;
      depth = value;
      trim();
    },
    reset(state) {
      states = [state];
      index = 0;
    },
    record(key, capture) {
      if (key === states[index].key) return;
      const state = capture();
      states.splice(index + 1);
      states.push(state);
      index++;
      trim();
    },
    step(direction, restore) {
      const next = index + direction;
      if (next < 0 || next >= states.length) return false;
      restore(states[next]);
      index = next;
      return true;
    }
  };
}
