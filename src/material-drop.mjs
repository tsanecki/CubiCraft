// HTML drag data is protected during dragover. Remember the local library ID
// for the preview; the actual drop must still read and validate the payload.
export const materialType = 'application/x-cubicraft-material';
let draggedId = null;

export function beginMaterialDrag(event, id) {
  draggedId = id;
  event.dataTransfer.effectAllowed = 'copy';
  event.dataTransfer.setData(materialType, id);
}

export function endMaterialDrag() {
  draggedId = null;
}

export function bindMaterialDrop(canvas, { pick, preview, clear, assign }) {
  const isMaterial = event => event.dataTransfer?.types.includes(materialType);
  canvas.addEventListener('dragover', event => {
    if (!isMaterial(event)) return;
    event.preventDefault();
    const target = draggedId ? pick(event, draggedId) : null;
    event.dataTransfer.dropEffect = target ? 'copy' : 'none';
    preview(target);
  });
  canvas.addEventListener('dragleave', clear);
  canvas.addEventListener('drop', event => {
    if (!isMaterial(event)) return;
    event.preventDefault();
    const id = event.dataTransfer.getData(materialType);
    // Re-pick at the final position, never rely on the last hover target.
    const target = id ? pick(event, id) : null;
    clear();
    endMaterialDrag();
    if (target) assign(target, id);
  });
}
