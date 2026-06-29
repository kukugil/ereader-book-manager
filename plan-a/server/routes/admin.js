// plan-a/server/routes/admin.js
const express = require('express');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const multer = require('multer');
const CONFIG = require('../config');
const { requireAdmin } = require('../middleware/admin-auth');
const { asyncHandler } = require('../middleware');
const db = require('../db');

const router = express.Router();

// Multer setup: accept .bin only, save to FIRMWARE_DIR
const firmwareUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (!fs.existsSync(CONFIG.FIRMWARE_DIR)) {
        fs.mkdirSync(CONFIG.FIRMWARE_DIR, { recursive: true });
      }
      cb(null, CONFIG.FIRMWARE_DIR);
    },
    filename: (req, file, cb) => {
      const name = path.basename(file.originalname);
      cb(null, name);
    },
  }),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.bin') {
      return cb(new Error('只允许上传 .bin 固件文件'));
    }
    cb(null, true);
  },
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB
});

/**
 * GET /api/v1/admin/firmware — list all firmware files
 */
router.get('/admin/firmware',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dir = CONFIG.FIRMWARE_DIR;
    let files = [];
    try {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      files = entries
        .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.bin'))
        .map(e => ({ name: e.name }));
    } catch {
      // Directory doesn't exist -> empty list
    }

    const result = [];
    for (const f of files) {
      try {
        const stat = await fsp.stat(path.join(dir, f.name));
        result.push({
          name: f.name,
          size: stat.size,
          updatedAt: stat.mtime.toISOString(),
        });
      } catch {
        result.push({ name: f.name, size: 0, updatedAt: '' });
      }
    }

    result.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    res.json({ firmware: result, dir: CONFIG.FIRMWARE_DIR });
  })
);

/**
 * POST /api/v1/admin/firmware/upload — upload a .bin file
 */
router.post('/admin/firmware/upload',
  requireAdmin,
  (req, res, next) => {
    firmwareUpload.single('firmware')(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ error: '文件过大，最大 500MB' });
        }
        return res.status(400).json({ error: err.message });
      }
      next();
    });
  },
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: '请选择固件文件' });
    }
    res.json({
      ok: true,
      name: req.file.filename,
      size: req.file.size,
    });
  }
);

/**
 * DELETE /api/v1/admin/firmware/:name — delete a firmware file
 */
router.delete('/admin/firmware/:name',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const basename = path.basename(req.params.name);
    const filePath = path.join(CONFIG.FIRMWARE_DIR, basename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: '文件不存在' });
    }

    await fsp.unlink(filePath);
    res.json({ ok: true });
  })
);

// ======= Book Management (soft-delete aware) =======

/**
 * GET /api/v1/admin/books/stats — per-SN book statistics
 */
router.get('/admin/books/stats',
  requireAdmin,
  (req, res) => {
    const stats = db.getBookStatsBySN();
    res.json({ stats });
  }
);

/**
 * GET /api/v1/admin/books — all books with pagination
 * Query: ?sn=XXX (filter by SN), ?deleted=1 (show only deleted), ?limit=200&offset=0
 */
router.get('/admin/books',
  requireAdmin,
  (req, res) => {
    const sn = req.query.sn || null;
    const showDeleted = req.query.deleted === '1';
    const limit = Math.min(parseInt(req.query.limit) || 200, 500);
    const offset = parseInt(req.query.offset) || 0;

    let books;
    if (sn) {
      books = db.getAllBooksBySn(sn);
      if (!showDeleted) {
        books = books.filter(b => b.deleted_at === null);
      } else {
        books = books.filter(b => b.deleted_at !== null);
      }
    } else {
      books = db.getAllBooks(limit, offset);
      if (!showDeleted) {
        books = books.filter(b => b.deleted_at === null);
      }
      books = books.slice(0, limit);
    }

    res.json({ books, total: books.length });
  }
);

module.exports = router;
