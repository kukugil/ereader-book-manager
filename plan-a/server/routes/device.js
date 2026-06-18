const express = require('express');
const db = require('../db');
const { regenerateManifest, readManifest } = require('../manifest');
const { validateSN, asyncHandler } = require('../middleware');
const { resolveBookFilePath, coverPath, fileExists, sanitizeTitle } = require('../storage');
const { v4: uuidv4 } = require('uuid');
const CONFIG = require('../config');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const router = express.Router();

/**
 * @openapi
 * /api/v1/devices/{sn}/books:
 *   get:
 *     tags: [Devices]
 *     summary: 获取设备图书列表
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *         description: 设备序列号
 *     responses:
 *       200:
 *         description: 图书列表
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sn: { type: string }
 *                 books:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Book'
 *       400:
 *         description: SN 格式无效
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/devices/:sn/books',
  validateSN,
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const books = db.getBooksBySn(sn);
    res.json({
      sn,
      books: books.map(b => ({
        book_id: b.book_id,
        title: b.title,
        author: b.author,
        file_size: b.file_size,
        format: b.format,
        file_type: b.file_type || 'book',
        type: (b.file_type || 'book') === 'waveform' ? 'firmware' : 'book',
        checksum: b.checksum ? `sha256:${b.checksum}` : '',
        metadata_version: b.metadata_version,
        selected: b.selected || 0,
        cover_url: `/dl/${sn}/covers/${b.book_id}.jpg`,
        download_url: `/dl/${sn}/books/${b.book_id}/${encodeURIComponent(sanitizeTitle(b.title))}.${b.format}`,
        created_at: b.created_at,
      })),
    });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/books/{bookId}:
 *   delete:
 *     tags: [Devices]
 *     summary: 删除图书
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *         description: 设备序列号
 *       - in: path
 *         name: bookId
 *         required: true
 *         schema: { type: string }
 *         description: 图书 ID
 *     responses:
 *       200:
 *         description: 删除成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 deleted: { type: boolean }
 *       404:
 *         description: 图书不存在
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.delete('/devices/:sn/books/:bookId',
  validateSN,
  asyncHandler(async (req, res) => {
    const { sn, bookId } = req.params;
    const book = db.getBook(bookId);
    if (!book || book.sn !== sn) {
      return res.status(404).json({ error: 'Book not found' });
    }

    // 用 resolveBookFilePath 找到实际文件并删除
    const filePath = await resolveBookFilePath(sn, book);
    try { await fsp.unlink(filePath); } catch {}
    try { await fsp.unlink(coverPath(sn, bookId)); } catch {}

    db.deleteBook(bookId);
    await regenerateManifest(sn);

    res.json({ deleted: true });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/books/reorder:
 *   put:
 *     tags: [Devices]
 *     summary: 重新排序图书
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *         description: 设备序列号
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [book_ids]
 *             properties:
 *               book_ids:
 *                 type: array
 *                 items: { type: string }
 *                 description: 按新顺序排列的图书 ID 列表
 *     responses:
 *       200:
 *         description: 排序成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok: { type: boolean }
 *       400:
 *         description: book_ids 无效
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.put('/devices/:sn/books/reorder',
  validateSN,
  express.json(),
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const { book_ids } = req.body;
    if (!Array.isArray(book_ids)) {
      return res.status(400).json({ error: 'book_ids must be an array' });
    }
    const existing = db.getBooksBySn(sn);
    const existingIds = new Set(existing.map(b => b.book_id));
    for (const id of book_ids) {
      if (!existingIds.has(id)) {
        return res.status(400).json({ error: `Unknown book_id: ${id}` });
      }
    }

    book_ids.forEach((id, i) => db.updateSortOrder(id, i));

    await regenerateManifest(sn);
    res.json({ ok: true });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/queue:
 *   get:
 *     tags: [Devices]
 *     summary: 获取选中书籍队列（供 MCU 下载）
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 选中书籍列表
 */
router.get('/devices/:sn/queue',
  validateSN,
  asyncHandler(async (req, res) => {
    const { buildQueue } = require('../manifest');
    res.json(buildQueue(req.validatedSN));
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/bundle:
 *   get:
 *     tags: [Devices]
 *     summary: 获取选中书籍的纯文本 URL 列表（供 MCU 逐行下载）
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 每行一个下载 URL 的纯文本
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 */
router.get('/devices/:sn/bundle',
  validateSN,
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const books = db.getSelectedBooksBySn(sn);
    const target = db.getDeviceTarget(sn);
    const urls = books.map(b =>
      `/dl/${sn}/books/${b.book_id}.${b.format}`
    );
    res.header('Content-Type', 'text/plain; charset=utf-8');
    // 第一行: target (1=flash, 0=TF卡), 后续行: 下载 URL
    res.send(String(target) + '\n' + urls.join('\n') + (urls.length > 0 ? '\n' : ''));
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/status:
 *   get:
 *     tags: [Devices]
 *     summary: 查询 SN 是否在数据库中存在
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: SN 状态
 */
router.get('/devices/:sn/status',
  validateSN,
  asyncHandler(async (req, res) => {
    const books = db.getBooksBySn(req.validatedSN);
    res.json({ exists: books.length > 0, book_count: books.length });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/books/select:
 *   put:
 *     tags: [Devices]
 *     summary: 选择要推送到设备的图书
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               book_ids: { type: array, items: { type: string } }
 *     responses:
 *       200:
 *         description: 选择成功
 */
router.put('/devices/:sn/books/select',
  validateSN,
  express.json(),
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const { book_ids, target } = req.body || {};
    const ids = Array.isArray(book_ids) ? book_ids : [];
    // Check for mixed waveform + book selection
    if (ids.length > 0) {
      const { isWaveformItem, isBookLikeItem } = require('../file-type');
      const allBooks = db.getBooksBySn(sn);
      let hasWaveform = false, hasBook = false;
      for (const b of allBooks) {
        if (!ids.includes(b.book_id)) continue;
        if (isWaveformItem(b)) hasWaveform = true;
        if (isBookLikeItem(b)) hasBook = true;
      }
      if (hasWaveform && hasBook) {
        return res.status(400).json({ error: '不能同时推送书籍文件和波形文件' });
      }
    }
    db.selectBooks(sn, ids);
    if (typeof target === 'number') {
      db.setDeviceTarget(sn, target);
    }
    await regenerateManifest(sn);
    res.json({ ok: true, selected: ids.length, target: db.getDeviceTarget(sn) });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/manifest:
 *   get:
 *     tags: [Devices]
 *     summary: 获取设备 manifest（调试用）
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *         description: 设备序列号
 *     responses:
 *       200:
 *         description: Manifest JSON
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: Manifest 不存在
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/devices/:sn/manifest',
  validateSN,
  asyncHandler(async (req, res) => {
    const manifest = await readManifest(req.validatedSN);
    if (!manifest) return res.status(404).json({ error: 'No manifest found' });
    res.json(manifest);
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/firmware:
 *   get:
 *     tags: [Devices]
 *     summary: 获取可用固件列表（读 /opt/plan-a/firmware/ 目录）
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: 固件列表
 */
router.get('/devices/:sn/firmware',
  validateSN,
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const dir = CONFIG.FIRMWARE_DIR;
    let files = [];
    try {
      const entries = await fsp.readdir(dir, { withFileTypes: true });
      files = entries
        .filter(e => e.isFile() && e.name.toLowerCase().endsWith('.bin'))
        .map(e => ({ name: e.name }));
    } catch {
      // 目录不存在或读取出错 → 返回空列表
    }

    // Get titles already pushed to this device (with and without .bin extension)
    const pushedTitles = new Set(
      db.getBooksBySn(sn).map(b => b.title)
    );
    const ext = '.bin';

    // Filter out firmware already pushed — compare both with and without extension
    files = files.filter(f => {
      const nameNoExt = f.name.toLowerCase().endsWith(ext)
        ? f.name.slice(0, -ext.length) : f.name;
      return !pushedTitles.has(f.name) && !pushedTitles.has(nameNoExt);
    });

    // 补充文件大小和修改时间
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

    // 按修改时间倒序，最新的在前
    result.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    res.json({
      sn,
      firmware: result,
      latest: result.length > 0 ? result[0] : null,
    });
  })
);

/**
 * @openapi
 * /api/v1/devices/{sn}/firmware/push:
 *   post:
 *     tags: [Devices]
 *     summary: 推送固件到设备 queue
 *     parameters:
 *       - in: path
 *         name: sn
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [filename]
 *             properties:
 *               filename:
 *                 type: string
 *                 example: "firmware_v2.1.3.bin"
 *     responses:
 *       200:
 *         description: 推送成功
 *       400:
 *         description: 文件不存在
 */
router.post('/devices/:sn/firmware/push',
  validateSN,
  express.json(),
  asyncHandler(async (req, res) => {
    const sn = req.validatedSN;
    const { filename } = req.body || {};
    if (!filename) return res.status(400).json({ error: '缺少 filename 参数' });

    // 安全检查：防止路径穿越
    const basename = path.basename(filename);
    const srcPath = path.join(CONFIG.FIRMWARE_DIR, basename);

    if (!fs.existsSync(srcPath)) {
      return res.status(400).json({ error: '固件文件不存在' });
    }

    const stat = fs.statSync(srcPath);

    // 复制到设备存储目录
    const { booksDir, ensureDirs, sha256File } = require('../storage');
    await ensureDirs(sn);
    const bookId = `b_${uuidv4().replace(/-/g, '').slice(0, 12)}`;
    const ext = path.extname(basename);
    const destPath = path.join(booksDir(sn), `${bookId}${ext}`);
    await fsp.copyFile(srcPath, destPath);

    // Compute checksum
    const checksum = await sha256File(destPath);

    // 写入数据库 — 字段格式与普通上传一致
    const sortOrder = (Date.now() / 1000) | 0;
    db.insertBook({
      book_id: bookId,
      sn,
      title: path.basename(basename, ext),  // strip .bin extension
      author: '',
      file_size: stat.size,
      format: ext.replace('.', ''),
      checksum,
      metadata_version: 1,
      sort_order: sortOrder,
      filename: `${bookId}${ext}`,
      file_type: 'waveform',
    });

    // 清除旧固件的选中状态，只推送这一个
    const { isWaveformItem } = require('../file-type');
    const allBooks = db.getBooksBySn(sn);
    const oldFirmwareIds = allBooks
      .filter(b => isWaveformItem(b) && b.book_id !== bookId)
      .map(b => b.book_id);

    // 标记当前固件为选中
    db.selectBooks(sn, [bookId]);

    // 清理旧固件（从数据库和磁盘）
    for (const oldId of oldFirmwareIds) {
      try {
        const oldBook = db.getBook(oldId);
        if (oldBook) {
          const { resolveBookFilePath, fileExists } = require('../storage');
          const oldPath = await resolveBookFilePath(sn, oldBook);
          if (await fileExists(oldPath)) await fsp.unlink(oldPath);
        }
      } catch { /* 清理失败不阻塞 */ }
      try { db.deleteBook(oldId); } catch {}
    }

    await regenerateManifest(sn);
    res.json({ ok: true, book_id: bookId, filename: basename, size: stat.size });
  })
);

module.exports = router;
