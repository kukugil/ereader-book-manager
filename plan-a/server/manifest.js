const fsp = require('fs/promises');
const db = require('./db');
const { manifestPath, atomicWrite, sanitizeTitle } = require('./storage');

function buildManifest(sn) {
  const books = db.getBooksBySn(sn);
  return formatBooks(sn, books);
}

function buildQueue(sn) {
  const books = db.getSelectedBooksBySn(sn);
  return formatBooks(sn, books);
}

function formatBooks(sn, books) {
  return {
    sn,
    version: Date.now(),
    updated_at: new Date().toISOString(),
    books: books.map((b, i) => {
      const title = b.title || 'Unknown';
      const format = b.format || 'txt';
      // Avoid double extension: if title already ends with ".{format}", don't append again
      const titleExt = title.endsWith(`.${format}`) ? title.slice(0, -(format.length + 1)) : title;
      return {
        book_id: b.book_id,
        title,
        author: b.author || 'Unknown',
        file_size: b.file_size,
        format,
        file_type: b.file_type || 'book',
        checksum: b.checksum ? `sha256:${b.checksum}` : '',
        metadata_version: b.metadata_version || 1,
        cover_url: `/dl/${sn}/covers/${b.book_id}.jpg`,
        download_url: `/dl/${sn}/books/${b.book_id}/${encodeURIComponent(sanitizeTitle(titleExt))}.${format}`,
        added_at: b.created_at,
        sort_order: i,
      };
    }),
  };
}

async function regenerateManifest(sn) {
  const manifest = buildManifest(sn);
  const path = require('path');
  await fsp.mkdir(path.dirname(manifestPath(sn)), { recursive: true });
  const content = JSON.stringify(manifest, null, 2);
  await atomicWrite(manifestPath(sn), content);
  return manifest;
}

async function readManifest(sn) {
  try {
    const data = await fsp.readFile(manifestPath(sn), 'utf-8');
    return JSON.parse(data);
  } catch {
    return null;
  }
}

module.exports = { buildManifest, buildQueue, regenerateManifest, readManifest };
