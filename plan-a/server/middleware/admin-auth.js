// plan-a/server/middleware/admin-auth.js
const PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

/**
 * POST /api/v1/admin/login — validate password, create session
 */
function adminLogin(req, res) {
  const { password } = req.body || {};
  if (!password || password !== PASSWORD) {
    return res.status(401).json({ error: '密码错误' });
  }
  req.session.adminLoggedIn = true;
  res.json({ ok: true });
}

/**
 * POST /api/v1/admin/logout — destroy session
 */
function adminLogout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ ok: true });
  });
}

/**
 * GET /api/v1/admin/check — check login status
 */
function adminCheck(req, res) {
  res.json({ loggedIn: !!req.session?.adminLoggedIn });
}

/**
 * Middleware: protect routes that require admin login
 */
function requireAdmin(req, res, next) {
  if (req.session?.adminLoggedIn) {
    return next();
  }
  res.status(401).json({ error: '请先登录' });
}

module.exports = { adminLogin, adminLogout, adminCheck, requireAdmin };
