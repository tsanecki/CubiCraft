export const maxImportedTriangles = 200000;
const meshCoordinates = 3;
export const meshChannels = 3; // Positions, normals and linear RGB.
const bytesPerVertex = meshCoordinates * meshChannels * Float32Array.BYTES_PER_ELEMENT;
export const maxExternalMeshBytes = maxImportedTriangles * 3 * bytesPerVertex;
export const maxExternalProjectBytes = 64 * 1024 * 1024;
export const externalAssetId = /^[a-f0-9]{32}$/;

export function validExternalMeshSize(size) {
  return Number.isInteger(size) && size > 0 && size <= maxExternalMeshBytes && size % (3 * bytesPerVertex) === 0;
}

export function externalMeshFloats(bytes) {
  if (!(bytes instanceof Uint8Array) || !validExternalMeshSize(bytes.byteLength)) {
    throw new Error('Nieprawidłowy rozmiar siatki importowanego obiektu.');
  }
  // ZIP buffers can start at an unaligned byte offset.
  const aligned = bytes.byteOffset % Float32Array.BYTES_PER_ELEMENT === 0 ? bytes : Uint8Array.from(bytes);
  return new Float32Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / Float32Array.BYTES_PER_ELEMENT);
}

export function validateExternalMesh(bytes) {
  const floats = externalMeshFloats(bytes);
  const length = floats.length / meshChannels;
  for (let i = 0; i < length; i++) {
    const min = i % meshCoordinates === 1 ? 0 : -0.5;
    const position = floats[i], normal = floats[length + i], color = floats[2 * length + i];
    if (!(position >= min && position <= min + 1 && normal >= -1 && normal <= 1 && color >= 0 && color <= 1)) {
      throw new Error('Nieprawidłowe dane siatki importowanego obiektu.');
    }
  }
}
