// Procedural, illustrative wood surfaces; dimensions in millimetres.
export const woodTextures = Object.freeze({
  'oak-solid': Object.freeze({ name: 'Płyta dębowa lita', fileName: 'oak-solid.jpg', widthMm: 600, heightMm: 1200, fallback: '#b88e5d' }),
  'ash-solid': Object.freeze({ name: 'Płyta jesionowa lita', fileName: 'ash-solid.jpg', widthMm: 600, heightMm: 1200, fallback: '#cdb68e' }),
  'beech-solid': Object.freeze({ name: 'Płyta bukowa lita', fileName: 'beech-solid.jpg', widthMm: 600, heightMm: 1200, fallback: '#c99f80' }),
  'softwood-solid': Object.freeze({ name: 'Płyta iglasta lita', fileName: 'softwood-solid.jpg', widthMm: 600, heightMm: 1200, fallback: '#dfbf83' }),
  'oak-glued': Object.freeze({ name: 'Klejonka dębowa', fileName: 'oak-glued.jpg', widthMm: 600, heightMm: 1200, fallback: '#b88e5d' }),
  'ash-glued': Object.freeze({ name: 'Klejonka jesionowa', fileName: 'ash-glued.jpg', widthMm: 600, heightMm: 1200, fallback: '#cdb68e' }),
  'beech-glued': Object.freeze({ name: 'Klejonka bukowa', fileName: 'beech-glued.jpg', widthMm: 600, heightMm: 1200, fallback: '#c99f80' }),
  'hardwood-plywood': Object.freeze({ name: 'Sklejka liściasta', fileName: 'hardwood-plywood.jpg', widthMm: 600, heightMm: 1200, fallback: '#d8c49b' }),
  'oak-flader': Object.freeze({ name: 'Płyta fornirowana dąb flader', fileName: 'oak-flader.jpg', widthMm: 600, heightMm: 1200, fallback: '#b88e5d' }),
  'oak-pasiak': Object.freeze({ name: 'Płyta fornirowana dąb pasiak', fileName: 'oak-pasiak.jpg', widthMm: 600, heightMm: 1200, fallback: '#b88e5d' }),
  'oak-burl': Object.freeze({ name: 'Płyta fornirowana dąb czeczot', fileName: 'oak-burl.jpg', widthMm: 600, heightMm: 1200, fallback: '#b18a58' }),
  'american-walnut': Object.freeze({ name: 'Płyta fornirowana orzech amerykański', fileName: 'american-walnut.jpg', widthMm: 600, heightMm: 1200, fallback: '#795338' }),
  'ash-veneer': Object.freeze({ name: 'Płyta fornirowana jesion', fileName: 'ash-veneer.jpg', widthMm: 600, heightMm: 1200, fallback: '#cdb68e' }),
  'rosewood-veneer': Object.freeze({ name: 'Płyta fornirowana palisander', fileName: 'rosewood-veneer.jpg', widthMm: 600, heightMm: 1200, fallback: '#81513d' }),
});

export function woodMaterials() {
  return Object.entries(woodTextures).map(([textureId, { name, widthMm, heightMm }]) => ({
    id: `wood-${textureId}`, name, category: 'wood', color: '#ffffff', transparency: 0,
    texture: { source: 'builtin', textureId, widthMm, heightMm }
  }));
}
