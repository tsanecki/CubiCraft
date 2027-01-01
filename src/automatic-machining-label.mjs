// UI-only provenance: keep the strict machining operation schema unchanged.
const blumOperations = new WeakSet();

export function markBlumOperations(operations) {
  for (const operation of operations) blumOperations.add(operation);
  return operations;
}

export function automaticMachiningLabel(operation) {
  if (blumOperations.has(operation)) return 'Blum';
  return operation.diameter === 0.3 ? 'GTV' : 'Mimośród / trzpień';
}
