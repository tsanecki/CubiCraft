const { writeFile } = require('node:fs/promises');
const MIME = 'application/vnd.oasis.opendocument.spreadsheet';
const headers = ['Nazwa obiektu', 'Nazwa elementu', 'Grubość', 'Wysokość', 'Szerokość',
  'Oklejanie po wysokości', 'Oklejanie po szerokości', 'Materiał'];
const xml = value => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[ch]);

function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length > 200000) throw new Error('Nieprawidłowa lista formatek.');
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 8 || ![0,1,7].every(i => typeof row[i] === 'string' && row[i].length <= 4096)
      || !row[1] || ![2,3,4].every(i => Number.isFinite(row[i]) && row[i] > 0)
      || ![5,6].every(i => Number.isInteger(row[i]) && row[i] >= 0 && row[i] <= 2)) {
      throw new Error('Nieprawidłowe dane formatki.');
    }
  }
}

function contentXml(rows, unit = 'mm') {
  validateRows(rows);
  const cell = (value, header = false) => typeof value === 'number'
    ? `<table:table-cell office:value-type="float" office:value="${value}"><text:p>${value}</text:p></table:table-cell>`
    : `<table:table-cell${header ? ' table:style-name="Header"' : ''} office:value-type="string"><text:p>${xml(value)}</text:p></table:table-cell>`;
  const row = (values, header = false) => '<table:table-row>' + values.map(value => cell(value, header)).join('') + '</table:table-row>';
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
<office:automatic-styles>
<style:style style:name="Header" style:family="table-cell"><style:table-cell-properties fo:background-color="#E4EAF1"/><style:text-properties fo:font-weight="bold"/></style:style>
${[4,5,2.4,2.4,2.4,4.7,4.9,9].map((w,i)=>`<style:style style:name="C${i}" style:family="table-column"><style:table-column-properties style:column-width="${w}cm"/></style:style>`).join('')}
</office:automatic-styles><office:body><office:spreadsheet><table:table table:name="Rozkrój płyt (${xml(unit)})">
${headers.map((_,i)=>`<table:table-column table:style-name="C${i}"/>`).join('')}
<table:table-header-rows>${row(headers,true)}</table:table-header-rows>${rows.map(r=>row(r)).join('')}
</table:table></office:spreadsheet></office:body></office:document-content>`;
}

function archiveEntries(rows, unit) {
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${MIME}" manifest:version="1.2"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  return { mimetype: [Buffer.from(MIME), { level: 0 }], 'content.xml': Buffer.from(contentXml(rows, unit)),
    'META-INF/manifest.xml': Buffer.from(manifest) };
}

async function writeCutList(filePath, rows, unit = 'mm') {
  const { convertLength, isLengthUnit } = await import('./length-units.mjs');
  if (!isLengthUnit(unit)) throw new Error('Nieprawidłowa jednostka rozkroju.');
  validateRows(rows);
  const converted = unit === 'mm' ? rows
    : rows.map(row => row.map((value, i) => i >= 2 && i <= 4 ? convertLength(value, 'mm', unit) : value));
  // ODF requires mimetype to be the first entry and stored uncompressed.
  const { zipSync } = require('fflate');
  await writeFile(filePath, zipSync(archiveEntries(converted, unit)));
}
module.exports = { writeCutList, contentXml, archiveEntries, validateRows };
