const Database = require('better-sqlite3');
const path = require('path');
const CONFIG = require('./config');

const DB_PATH = path.join(CONFIG.STORAGE_ROOT, 'metadata.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      book_id       TEXT PRIMARY KEY,
      sn            TEXT NOT NULL,
      title         TEXT DEFAULT '',
      author        TEXT DEFAULT '',
      file_size     INTEGER NOT NULL,
      format        TEXT NOT NULL,
      checksum      TEXT DEFAULT '',
      metadata_version INTEGER DEFAULT 1,
      sort_order    INTEGER DEFAULT 0,
      selected      INTEGER DEFAULT 0,
      created_at    TEXT DEFAULT (datetime('now')),
      updated_at    TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_books_sn ON books(sn);
    CREATE INDEX IF NOT EXISTS idx_books_sn_sort ON books(sn, sort_order);
  `);
  // Migration: add columns to existing databases
  try { db.exec('ALTER TABLE books ADD COLUMN selected INTEGER DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE books ADD COLUMN filename TEXT DEFAULT \'\''); } catch {}
  try { db.exec('ALTER TABLE books ADD COLUMN file_type TEXT DEFAULT \'book\''); } catch {}
  try { db.exec('ALTER TABLE books ADD COLUMN deleted_at TEXT DEFAULT NULL'); } catch {}

  // Device-level config
  db.exec(`CREATE TABLE IF NOT EXISTS device_config (
    sn TEXT PRIMARY KEY,
    target INTEGER DEFAULT 1
  )`);

  // Migrate: fix garbled GBK titles (Windows curl uploads with non-UTF-8 filenames)
  try {
    const books = db.prepare('SELECT book_id, title FROM books WHERE deleted_at IS NULL').all();
    const update = db.prepare('UPDATE books SET title = ?, updated_at = datetime(\"now\") WHERE book_id = ?');
    let _fixed = 0;
    for (const b of books) {
      const str = b.title;
      if (!str || /[一-鿿]/.test(str)) continue;
      const bytes = new Uint8Array(str.length);
      let hasHigh = false;
      for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); bytes[i] = c; if (c > 0x7F) hasHigh = true; }
      if (!hasHigh) continue;
      try {
        const decoder = new TextDecoder('gb18030', { fatal: true });
        const corrected = decoder.decode(bytes);
        if (/[一-鿿]/.test(corrected)) { update.run(corrected, b.book_id); _fixed++; }
      } catch {}
    }
    if (_fixed > 0) console.log('GBK title migration: fixed ' + _fixed + ' garbled book titles');
  } catch { /* migration best-effort */ }
}

function insertBook(book) {
  const stmt = getDb().prepare(`
    INSERT INTO books (book_id, sn, title, author, file_size, format, checksum, metadata_version, sort_order, filename, file_type)
    VALUES (@book_id, @sn, @title, @author, @file_size, @format, @checksum, @metadata_version, @sort_order, @filename, @file_type)
    ON CONFLICT(book_id) DO UPDATE SET
      title = excluded.title,
      author = excluded.author,
      file_size = excluded.file_size,
      format = excluded.format,
      checksum = excluded.checksum,
      filename = excluded.filename,
      file_type = excluded.file_type,
      metadata_version = metadata_version + 1,
      updated_at = datetime('now')
  `);
  return stmt.run(book);
}

function getBooksBySn(sn) {
  return getDb().prepare(
    'SELECT * FROM books WHERE sn = ? AND deleted_at IS NULL ORDER BY sort_order ASC, created_at DESC'
  ).all(sn);
}

function getBook(bookId) {
  return getDb().prepare('SELECT * FROM books WHERE book_id = ? AND deleted_at IS NULL').get(bookId);
}

function deleteBook(bookId) {
  return getDb().prepare(
    "UPDATE books SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE book_id = ? AND deleted_at IS NULL"
  ).run(bookId);
}

function updateSortOrder(bookId, sortOrder) {
  return getDb().prepare(
    'UPDATE books SET sort_order = ?, updated_at = datetime(\'now\') WHERE book_id = ?'
  ).run(sortOrder, bookId);
}

function updateMetadata(bookId, fields) {
  const sets = [];
  const vals = {};
  for (const [k, v] of Object.entries(fields)) {
    sets.push(`${k} = @${k}`);
    vals[k] = v;
  }
  vals.book_id = bookId;
  return getDb().prepare(
    `UPDATE books SET ${sets.join(', ')}, metadata_version = metadata_version + 1, updated_at = datetime('now') WHERE book_id = @book_id`
  ).run(vals);
}

function selectBooks(sn, bookIds) {
  const db = getDb();
  const reset = db.prepare('UPDATE books SET selected = 0 WHERE sn = ?');
  reset.run(sn);
  if (bookIds && bookIds.length > 0) {
    const set = db.prepare('UPDATE books SET selected = 1 WHERE book_id = ? AND sn = ?');
    const tx = db.transaction((ids) => {
      for (const id of ids) set.run(id, sn);
    });
    tx(bookIds);
  }
}

function getSelectedBooksBySn(sn) {
  return getDb().prepare(
    'SELECT * FROM books WHERE sn = ? AND selected = 1 AND deleted_at IS NULL ORDER BY sort_order ASC, created_at DESC'
  ).all(sn);
}

// Admin: all books including deleted
function getAllBooksBySn(sn) {
  return getDb().prepare(
    'SELECT * FROM books WHERE sn = ? ORDER BY deleted_at IS NULL DESC, created_at DESC'
  ).all(sn);
}

// Admin: all books across all SNs (with pagination support)
function getAllBooks(limit = 200, offset = 0) {
  return getDb().prepare(
    'SELECT * FROM books ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).all(limit, offset);
}

// Admin: count total books per SN
function getBookStatsBySN() {
  return getDb().prepare(
    "SELECT sn, COUNT(*) as total, SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) as active, SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) as deleted, SUM(CASE WHEN deleted_at IS NULL THEN file_size ELSE 0 END) as total_size FROM books GROUP BY sn ORDER BY sn"
  ).all();
}

function setDeviceTarget(sn, target) {
  getDb().prepare(
    'INSERT INTO device_config (sn, target) VALUES (?, ?) ON CONFLICT(sn) DO UPDATE SET target = excluded.target'
  ).run(sn, target ? 1 : 0);
}

function getDeviceTarget(sn) {
  const row = getDb().prepare('SELECT target FROM device_config WHERE sn = ?').get(sn);
  return row ? row.target : 1; // 默认 flash
}

function closeDb() {
  if (db) { db.close(); db = null; }
}

module.exports = { getDb, insertBook, getBooksBySn, getBook, deleteBook, updateSortOrder, updateMetadata, selectBooks, getSelectedBooksBySn, setDeviceTarget, getDeviceTarget, closeDb, getAllBooksBySn, getAllBooks, getBookStatsBySN };
