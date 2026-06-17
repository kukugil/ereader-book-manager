# Admin Firmware Upload + UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace SCP firmware upload with web admin panel + CLI tool, and redesign firmware update page to match setup-guide style.

**Architecture:** Express session-based admin auth, new `/api/v1/admin/*` routes with multer upload, Next.js `/admin` pages with sidebar layout, and a complete rewrite of `firmware-update.tsx` with step-card design language.

**Tech Stack:** Express 4, express-session, multer, Next.js 16 (Turbopack), Tailwind CSS 4, SQLite

---

### Task 1: Remove .bin from user-facing upload

**Files:**
- Modify: `plan-a/server/config.js:18`
- Modify: `plan-a/frontend/components/upload-tab.tsx:109-113`

- [ ] **Step 1: Remove .bin from server allowed extensions**

```js
// config.js line 18 — change from:
ALLOWED_EXTENSIONS: ['.epub', '.txt', '.bin'],
// to:
ALLOWED_EXTENSIONS: ['.epub', '.txt'],
```

- [ ] **Step 2: Remove .bin from upload-tab accept list**

```tsx
// upload-tab.tsx lines 109-113 — remove the 'application/octet-stream' entry
accept: {
  'text/plain': ['.txt'],
  'application/epub+zip': ['.epub'],
  // REMOVE: 'application/octet-stream': ['.bin']
},
```

- [ ] **Step 3: Commit**

```bash
git add plan-a/server/config.js plan-a/frontend/components/upload-tab.tsx
git commit -m "fix: remove .bin from user-facing upload, firmware now uses SCP+QR flow"
```

---

### Task 2: Install express-session

**Files:**
- Modify: `plan-a/package.json`

- [ ] **Step 1: Install express-session**

```bash
cd plan-a && npm install express-session
```

- [ ] **Step 2: Verify installation**

```bash
node -e "require('express-session')" && echo "OK"
```
Expected: `OK`

- [ ] **Step 3: Commit**

```bash
git add plan-a/package.json plan-a/package-lock.json
git commit -m "deps: add express-session for admin auth"
```

---

### Task 3: Create admin-auth middleware

**Files:**
- Create: `plan-a/server/middleware/admin-auth.js`

- [ ] **Step 1: Write the admin-auth middleware**

```js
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
```

- [ ] **Step 2: Add session configuration to app.js**

In `plan-a/server/app.js`, add after `app.use(express.json());`:

```js
const session = require('express-session');
app.use(session({
  secret: process.env.SESSION_SECRET || 'ereader-admin-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  },
}));
```

- [ ] **Step 3: Commit**

```bash
git add plan-a/server/middleware/admin-auth.js plan-a/server/app.js
git commit -m "feat: add admin session auth middleware"
```

---

### Task 4: Create admin API routes

**Files:**
- Create: `plan-a/server/routes/admin.js`

- [ ] **Step 1: Write the admin routes**

```js
// plan-a/server/routes/admin.js
const express = require('express');
const path = require('path');
const fs = require('fs');
const fsp = require('fs/promises');
const multer = require('multer');
const CONFIG = require('../config');
const { requireAdmin } = require('../middleware/admin-auth');
const { asyncHandler } = require('../middleware');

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
      // Sanitize: keep original name, prevent path traversal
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
      // Directory doesn't exist → empty list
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

module.exports = router;
```

- [ ] **Step 2: Register routes in app.js**

In `plan-a/server/app.js`, add after the existing route mounts:

```js
const adminRoutes = require('./routes/admin');
app.use('/api/v1', adminRoutes);
```

And import the admin auth routes (login/logout/check) — add these before the adminRoutes mount:

```js
const { adminLogin, adminLogout, adminCheck } = require('./middleware/admin-auth');
app.post('/api/v1/admin/login', adminLogin);
app.post('/api/v1/admin/logout', adminLogout);
app.get('/api/v1/admin/check', adminCheck);
```

- [ ] **Step 3: Verify routes exist**

```bash
node -e "
const app = require('./plan-a/server/app');
const routes = [];
app._router.stack.forEach(r => {
  if (r.route) routes.push(r.route.path + ' ' + Object.keys(r.route.methods));
});
console.log(routes.filter(r => r.includes('admin')).join('\n'));
"
```
Expected: Shows all admin routes

- [ ] **Step 4: Commit**

```bash
git add plan-a/server/routes/admin.js plan-a/server/app.js
git commit -m "feat: add admin API routes for firmware management"
```

---

### Task 5: Create admin frontend — login page

**Files:**
- Create: `plan-a/frontend/components/admin-login.tsx`

- [ ] **Step 1: Write the admin login component**

```tsx
// plan-a/frontend/components/admin-login.tsx
"use client"

import { useState } from "react"

interface AdminLoginProps {
  onLogin: () => void
}

export function AdminLogin({ onLogin }: AdminLoginProps) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) return
    setLoading(true)
    setError("")
    try {
      const resp = await fetch("/api/v1/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      })
      if (resp.ok) {
        onLogin()
      } else {
        const body = await resp.json().catch(() => ({ error: "登录失败" }))
        setError(body.error || "登录失败")
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4 text-foreground">
            <rect x="24" y="16" width="16" height="4" fill="currentColor"/>
            <rect x="24" y="20" width="4" height="4" fill="currentColor"/>
            <rect x="36" y="20" width="4" height="4" fill="currentColor"/>
            <rect x="20" y="24" width="4" height="4" fill="currentColor"/>
            <rect x="40" y="24" width="4" height="4" fill="currentColor"/>
            <rect x="16" y="28" width="32" height="4" fill="currentColor"/>
            <rect x="16" y="32" width="4" height="8" fill="currentColor"/>
            <rect x="44" y="32" width="4" height="8" fill="currentColor"/>
            <rect x="20" y="40" width="24" height="4" fill="currentColor"/>
            <rect x="28" y="44" width="8" height="4" fill="currentColor"/>
          </svg>
          <h1 className="text-xl font-semibold text-foreground mb-1">管理后台</h1>
          <p className="text-sm text-muted-foreground">请输入管理员密码</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-sm p-6">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="管理员密码"
            autoFocus
            className="w-full px-4 py-3 text-sm bg-background border border-border rounded-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-4"
          />
          {error && (
            <p className="text-sm text-destructive mb-4">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading || !password}
            className="w-full py-3 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors disabled:opacity-50 pixel-button"
          >
            {loading ? "验证中…" : "登录"}
          </button>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add plan-a/frontend/components/admin-login.tsx
git commit -m "feat: add admin login page component"
```

---

### Task 6: Create admin frontend — sidebar layout + firmware manager

**Files:**
- Create: `plan-a/frontend/components/admin-sidebar.tsx`
- Create: `plan-a/frontend/components/firmware-manager.tsx`

- [ ] **Step 1: Write the admin sidebar component**

```tsx
// plan-a/frontend/components/admin-sidebar.tsx
"use client"

interface NavItem {
  label: string
  icon: string
  active: boolean
  disabled?: boolean
}

interface AdminSidebarProps {
  active: string
  onNav: (key: string) => void
  onLogout: () => void
}

export function AdminSidebar({ active, onNav, onLogout }: AdminSidebarProps) {
  const items: NavItem[] = [
    { label: "固件管理", icon: "📦", active: active === "firmware" },
    { label: "设备列表", icon: "📋", active: active === "devices", disabled: true },
  ]

  return (
    <aside className="w-56 flex-shrink-0 border-r border-border bg-card min-h-screen flex flex-col">
      <div className="px-5 py-5 border-b border-border">
        <h2 className="text-sm font-semibold text-foreground tracking-wide">管理后台</h2>
        <p className="text-[11px] text-muted-foreground mt-0.5">E-Reader Admin</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map((item) => (
          <button
            key={item.label}
            onClick={() => !item.disabled && onNav(item.label === "固件管理" ? "firmware" : "devices")}
            disabled={item.disabled}
            className={`w-full text-left px-4 py-2.5 text-sm rounded-sm transition-colors flex items-center gap-3
              ${item.active
                ? "bg-primary/10 text-primary font-medium"
                : item.disabled
                  ? "text-muted-foreground/50 cursor-not-allowed"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              }`}
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
            {item.disabled && (
              <span className="ml-auto text-[10px] text-muted-foreground/50">即将推出</span>
            )}
          </button>
        ))}
      </nav>

      <div className="px-3 py-4 border-t border-border">
        <button
          onClick={onLogout}
          className="w-full text-left px-4 py-2.5 text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/5 rounded-sm transition-colors"
        >
          ← 退出登录
        </button>
      </div>
    </aside>
  )
}
```

- [ ] **Step 2: Write the firmware manager component**

```tsx
// plan-a/frontend/components/firmware-manager.tsx
"use client"

import { useState, useEffect, useCallback } from "react"
import { useDropzone } from "react-dropzone"

interface FirmwareEntry {
  name: string
  size: number
  updatedAt: string
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  } catch { return iso }
}

export function FirmwareManager() {
  const [firmware, setFirmware] = useState<FirmwareEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")

  const loadList = useCallback(async () => {
    try {
      const resp = await fetch("/api/v1/admin/firmware")
      if (resp.ok) {
        const data = await resp.json()
        setFirmware(data.firmware || [])
      } else if (resp.status === 401) {
        // session expired, handled by layout
      }
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadList() }, [loadList])

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return
    setUploading(true)
    setError("")
    for (const file of acceptedFiles) {
      try {
        const formData = new FormData()
        formData.append("firmware", file)
        const resp = await fetch("/api/v1/admin/firmware/upload", {
          method: "POST",
          body: formData,
        })
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({ error: "上传失败" }))
          setError(body.error || "上传失败")
        }
      } catch {
        setError("网络错误")
      }
    }
    setUploading(false)
    loadList()
  }, [loadList])

  const handleDelete = async (name: string) => {
    if (!confirm(`确定删除 ${name}？`)) return
    try {
      const resp = await fetch(`/api/v1/admin/firmware/${encodeURIComponent(name)}`, {
        method: "DELETE",
      })
      if (resp.ok) {
        loadList()
      } else {
        const body = await resp.json().catch(() => ({ error: "删除失败" }))
        setError(body.error || "删除失败")
      }
    } catch {
      setError("网络错误")
    }
  }

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/octet-stream': ['.bin'] },
    maxSize: 500 * 1024 * 1024,
    disabled: uploading,
  })

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-foreground mb-1">固件管理</h3>
        <p className="text-sm text-muted-foreground">上传 .bin 固件到服务器仓库，用户扫码后即可推送更新</p>
      </div>

      {/* Upload Zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed p-8 text-center cursor-pointer transition-all duration-200
          ${isDragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 bg-card/50"}
          ${uploading ? "opacity-50 cursor-wait" : ""}`}
      >
        <input {...getInputProps()} />
        <svg width="40" height="40" viewBox="0 0 64 64" className="mx-auto mb-3 text-primary">
          <rect x="28" y="24" width="8" height="24" fill="currentColor"/>
          <rect x="20" y="24" width="8" height="4" fill="currentColor"/>
          <rect x="36" y="24" width="8" height="4" fill="currentColor"/>
          <rect x="24" y="20" width="8" height="4" fill="currentColor"/>
          <rect x="32" y="20" width="8" height="4" fill="currentColor"/>
          <rect x="28" y="16" width="8" height="4" fill="currentColor"/>
          <rect x="16" y="52" width="32" height="4" fill="currentColor"/>
        </svg>
        <p className="text-sm text-primary mb-1">
          {uploading ? "上传中…" : isDragActive ? "松开以上传固件" : "拖拽 .bin 文件到此处或点击上传"}
        </p>
        <p className="text-xs text-muted-foreground">仅支持 .bin 格式固件文件</p>
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-sm px-4 py-3 text-sm text-destructive">
          {error}
          <button onClick={() => setError("")} className="ml-3 underline">关闭</button>
        </div>
      )}

      {/* Firmware List */}
      <div className="bg-card border border-border rounded-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-border bg-secondary/30">
          <p className="text-xs text-muted-foreground uppercase tracking-wider">
            已上传固件 {loading ? "" : `(${firmware.length})`}
          </p>
        </div>

        {loading ? (
          <div className="px-5 py-8 text-center text-sm text-muted-foreground">加载中…</div>
        ) : firmware.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-sm text-muted-foreground">暂无固件文件</p>
            <p className="text-xs text-muted-foreground mt-1">上传 .bin 文件以开始</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {firmware.map((f) => (
              <div key={f.name} className="px-5 py-3.5 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatSize(f.size)} · {formatDate(f.updatedAt)}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(f.name)}
                  className="text-xs text-muted-foreground hover:text-destructive transition-colors flex-shrink-0 px-3 py-1.5 border border-border rounded-sm hover:border-destructive/50"
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add plan-a/frontend/components/admin-sidebar.tsx plan-a/frontend/components/firmware-manager.tsx
git commit -m "feat: add admin sidebar and firmware manager components"
```

---

### Task 7: Create admin page (Next.js app router)

**Files:**
- Create: `plan-a/frontend/app/admin/page.tsx`

- [ ] **Step 1: Write the admin page**

```tsx
// plan-a/frontend/app/admin/page.tsx
"use client"

import { useState, useEffect } from "react"
import { AdminLogin } from "@/components/admin-login"
import { AdminSidebar } from "@/components/admin-sidebar"
import { FirmwareManager } from "@/components/firmware-manager"

export default function AdminPage() {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null) // null = checking
  const [activeNav, setActiveNav] = useState("firmware")

  useEffect(() => {
    fetch("/api/v1/admin/check")
      .then(r => r.json())
      .then(d => setLoggedIn(d.loggedIn))
      .catch(() => setLoggedIn(false))
  }, [])

  const handleLogout = async () => {
    await fetch("/api/v1/admin/logout", { method: "POST" })
    setLoggedIn(false)
  }

  // Checking session…
  if (loggedIn === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-muted-foreground">验证中…</p>
      </div>
    )
  }

  // Not logged in
  if (!loggedIn) {
    return <AdminLogin onLogin={() => setLoggedIn(true)} />
  }

  // Logged in — show dashboard
  return (
    <div className="flex min-h-screen bg-background">
      <AdminSidebar active={activeNav} onNav={setActiveNav} onLogout={handleLogout} />
      <main className="flex-1 p-6 lg:p-8 overflow-auto">
        <div className="max-w-3xl">
          {activeNav === "firmware" && <FirmwareManager />}
          {/* Future: activeNav === "devices" && <DeviceList /> */}
        </div>
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Verify the page builds**

```bash
cd plan-a/frontend && npx next build 2>&1 | tail -5
```
Expected: Build succeeds without errors

- [ ] **Step 3: Commit**

```bash
git add plan-a/frontend/app/admin/page.tsx
git commit -m "feat: add admin dashboard page with login gate"
```

---

### Task 8: Create CLI upload script

**Files:**
- Create: `scripts/upload-firmware.sh`

- [ ] **Step 1: Write the CLI script**

```bash
#!/usr/bin/env bash
# scripts/upload-firmware.sh
# Upload a .bin firmware file to the admin API
#
# Usage:
#   ./scripts/upload-firmware.sh firmware.bin
#   ./scripts/upload-firmware.sh firmware.bin http://124.222.157.77:3001
#
# Admin password from ADMIN_PASSWORD env var, or defaults to 'admin123'

set -euo pipefail

FILE="${1:-}"
HOST="${2:-http://localhost:3001}"
PASSWORD="${ADMIN_PASSWORD:-admin123}"

if [ -z "$FILE" ]; then
  echo "用法: $0 <firmware.bin> [server-url]"
  echo "示例: $0 firmware_v2.1.3.bin http://124.222.157.77:3001"
  echo ""
  echo "环境变量:"
  echo "  ADMIN_PASSWORD  管理员密码 (默认: admin123)"
  exit 1
fi

if [ ! -f "$FILE" ]; then
  echo "错误: 文件不存在: $FILE"
  exit 1
fi

EXT="${FILE##*.}"
if [ "$EXT" != "bin" ]; then
  echo "错误: 只支持 .bin 固件文件"
  exit 1
fi

echo "上传固件: $(basename "$FILE") ($(du -h "$FILE" | cut -f1))"
echo "服务器: $HOST"

# Step 1: Login
echo "→ 登录..."
LOGIN_RESP=$(curl -s -X POST "$HOST/api/v1/admin/login" \
  -H "Content-Type: application/json" \
  -d "{\"password\":\"$PASSWORD\"}" \
  -c /tmp/ereader-admin-cookies.txt)

if echo "$LOGIN_RESP" | grep -q '"ok":true'; then
  echo "  登录成功"
else
  echo "  登录失败: $LOGIN_RESP"
  exit 1
fi

# Step 2: Upload
echo "→ 上传固件..."
UPLOAD_RESP=$(curl -s -X POST "$HOST/api/v1/admin/firmware/upload" \
  -F "firmware=@$FILE" \
  -b /tmp/ereader-admin-cookies.txt)

if echo "$UPLOAD_RESP" | grep -q '"ok":true'; then
  echo "  上传成功: $(echo "$UPLOAD_RESP" | grep -o '"name":"[^"]*"')"
else
  echo "  上传失败: $UPLOAD_RESP"
  exit 1
fi

# Step 3: Logout
curl -s -X POST "$HOST/api/v1/admin/logout" -b /tmp/ereader-admin-cookies.txt > /dev/null
rm -f /tmp/ereader-admin-cookies.txt

echo "完成"
```

- [ ] **Step 2: Make executable and test syntax**

```bash
chmod +x scripts/upload-firmware.sh
bash -n scripts/upload-firmware.sh && echo "Syntax OK"
```
Expected: `Syntax OK`

- [ ] **Step 3: Commit**

```bash
git add scripts/upload-firmware.sh
git commit -m "feat: add CLI firmware upload script"
```

---

### Task 9: Redesign firmware-update.tsx

**Files:**
- Modify: `plan-a/frontend/components/firmware-update.tsx` (full rewrite)

- [ ] **Step 1: Rewrite firmware-update.tsx with step-card design**

```tsx
"use client"

import { useState, useEffect } from "react"

interface FirmwareFile {
  name: string
  size: number
  updatedAt: string
}

interface FirmwareData {
  sn: string
  firmware: FirmwareFile[]
  latest: FirmwareFile | null
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  if (!iso) return ""
  try {
    const d = new Date(iso)
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${d.getFullYear()}/${m}/${day}`
  } catch { return iso }
}

export function FirmwareUpdate({ sn }: { sn: string }) {
  const [data, setData] = useState<FirmwareData | null>(null)
  const [loading, setLoading] = useState(true)
  const [pushing, setPushing] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const resp = await fetch(`/api/v1/devices/${encodeURIComponent(sn)}/firmware`)
        if (!cancelled) {
          if (resp.ok) setData(await resp.json())
          else setError("加载固件信息失败")
        }
      } catch {
        if (!cancelled) setError("网络错误，请重试")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [sn])

  const handlePush = async () => {
    if (!data?.latest) return
    setPushing(true)
    setError("")
    try {
      const resp = await fetch(
        `/api/v1/devices/${encodeURIComponent(sn)}/firmware/push`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: data.latest.name }),
        }
      )
      if (resp.ok) setDone(true)
      else {
        const body = await resp.json().catch(() => ({ error: "推送失败" }))
        setError(body.error || "推送失败")
      }
    } catch {
      setError("网络错误，请重试")
    } finally {
      setPushing(false)
    }
  }

  return (
    <div className="w-full max-w-[460px] mx-auto">
      {/* Header */}
      <div className="text-center mb-8">
        {/* Pixel chip icon */}
        <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4 text-foreground">
          <rect x="16" y="12" width="32" height="40" fill="none" stroke="currentColor" strokeWidth="2"/>
          <rect x="20" y="16" width="24" height="28" fill="currentColor" opacity="0.1"/>
          <rect x="28" y="24" width="8" height="8" fill="currentColor" opacity="0.3"/>
          <rect x="24" y="36" width="16" height="2" fill="currentColor" opacity="0.2"/>
          <rect x="24" y="40" width="12" height="2" fill="currentColor" opacity="0.2"/>
          <rect x="20" y="8" width="4" height="4" fill="currentColor"/>
          <rect x="28" y="8" width="8" height="4" fill="currentColor"/>
          <rect x="40" y="8" width="4" height="4" fill="currentColor"/>
        </svg>
        <h1 className="text-2xl font-semibold text-foreground tracking-tight mb-2">固件更新</h1>
        <p className="text-sm text-muted-foreground">
          设备 SN <code className="font-mono text-foreground font-medium ml-1">{sn}</code>
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="bg-card border border-border rounded-sm px-10 py-14 text-center">
          <div className="flex gap-1.5 justify-center mb-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="w-2 h-2 bg-muted-foreground/40 animate-pulse"
                style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
          <p className="text-sm text-muted-foreground">加载固件信息…</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="bg-card border border-border rounded-sm px-8 py-10 text-center">
          <p className="text-sm text-destructive mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 text-sm border border-border rounded-sm hover:bg-secondary transition-colors"
          >
            重试
          </button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && data && !data.latest && !done && (
        <div className="bg-card border border-border rounded-sm px-8 py-12 text-center">
          <svg width="40" height="40" viewBox="0 0 64 64" className="mx-auto mb-4 text-muted-foreground/60">
            <rect x="28" y="16" width="8" height="24" fill="currentColor"/>
            <rect x="16" y="36" width="32" height="6" fill="currentColor"/>
            <rect x="20" y="12" width="6" height="8" fill="currentColor"/>
            <rect x="38" y="12" width="6" height="8" fill="currentColor"/>
          </svg>
          <p className="text-sm text-muted-foreground mb-1">暂无可用固件</p>
          <p className="text-xs text-muted-foreground mb-4">请联系设备供应商获取最新固件</p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2 text-xs border border-border rounded-sm hover:bg-secondary transition-colors"
          >
            刷新检查
          </button>
        </div>
      )}

      {/* Done */}
      {done && data?.latest && (
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          <div className="px-8 py-10 text-center">
            <svg width="48" height="48" viewBox="0 0 64 64" className="mx-auto mb-4" style={{ color: "var(--success)" }}>
              <rect x="16" y="28" width="12" height="12" fill="currentColor"/>
              <rect x="28" y="36" width="20" height="12" fill="currentColor"/>
              <rect x="48" y="24" width="8" height="4" fill="currentColor"/>
            </svg>
            <h2 className="text-xl font-semibold text-foreground mb-2">固件已推送</h2>
            <code className="text-sm text-foreground font-medium">{sn}</code>
          </div>

          <div className="border-t border-border px-7 py-5">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--success)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#e6f0e8", color: "var(--success)" }}>
                ✓ DONE
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground break-all">{data.latest.name}</p>
                <p className="text-xs text-muted-foreground mt-1">已加入同步队列，阅读器蓝牙同步时自动下载更新</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-5">
              <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">大小</p>
                <p className="text-sm font-semibold text-foreground">{formatSize(data.latest.size)}</p>
              </div>
              <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">状态</p>
                <p className="text-sm font-semibold" style={{ color: "var(--success)" }}>已推送</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ready state — the main card */}
      {!loading && !error && data?.latest && !done && (
        <div className="bg-card border border-border rounded-sm overflow-hidden">
          {/* Step 1: Check firmware version (green) */}
          <div className="px-7 py-6">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--success)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#e6f0e8", color: "var(--success)" }}>
                STEP 1
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">检查固件版本</p>
                <p className="text-xs text-muted-foreground mt-1">确认以下固件是否为最新可用版本</p>
              </div>
            </div>

            {/* Firmware file info */}
            <div className="ml-[30px] mt-4">
              <p className="text-base font-bold text-foreground break-all leading-snug">
                📦 {data.latest.name}
              </p>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">大小</p>
                  <p className="text-sm font-semibold text-foreground">{formatSize(data.latest.size)}</p>
                </div>
                <div className="bg-secondary/50 rounded-sm px-4 py-3 text-center">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">日期</p>
                  <p className="text-sm font-semibold text-foreground">{formatDate(data.latest.updatedAt)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-border" />

          {/* Step 2: Push (orange) */}
          <div className="px-7 py-6">
            <div className="flex items-start gap-3" style={{ borderLeft: "4px solid var(--accent)", paddingLeft: "14px" }}>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-sm tracking-wider flex-shrink-0"
                style={{ background: "#faf0e8", color: "var(--accent)" }}>
                STEP 2
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">推送到设备</p>
                <p className="text-xs text-muted-foreground mt-1">固件将通过蓝牙自动传输到你的阅读器</p>
              </div>
            </div>

            <div className="mt-5">
              <button
                onClick={handlePush}
                disabled={pushing}
                className="w-full py-3.5 text-sm font-semibold text-primary-foreground bg-primary rounded-sm hover:bg-primary/80 transition-colors disabled:opacity-50 pixel-button"
              >
                {pushing ? "推送中…" : "🔄 一键更新固件"}
              </button>
              <p className="text-[11px] text-muted-foreground text-center mt-3 leading-relaxed">
                请确保手机蓝牙已连接阅读器<br />阅读器同步时将自动下载固件
              </p>
            </div>
          </div>

          {/* Decorative corners */}
          <div className="absolute top-0 left-0 w-3 h-3 border-l-2 border-t-2 border-border pointer-events-none" style={{ position: "relative" }}>
            <span className="absolute top-0 left-0 w-3 h-3 border-l-2 border-t-2 border-border" />
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Verify the build**

```bash
cd plan-a/frontend && npx next build 2>&1 | tail -10
```
Expected: Build succeeds

- [ ] **Step 3: Commit**

```bash
git add plan-a/frontend/components/firmware-update.tsx
git commit -m "feat: redesign firmware update page with step-card layout"
```

---

### Task 10: Integration verification

- [ ] **Step 1: Start dev server and test admin login**

```bash
# Terminal 1: start server
cd plan-a && node server/index.js &
sleep 2

# Test admin check (unauthenticated)
curl -s http://localhost:3001/api/v1/admin/check
# Expected: {"loggedIn":false}

# Test admin login (wrong password)
curl -s -X POST http://localhost:3001/api/v1/admin/login \
  -H "Content-Type: application/json" \
  -d '{"password":"wrong"}'
# Expected: {"error":"密码错误"}

# Test admin login (correct password)
curl -s -X POST http://localhost:3001/api/v1/admin/login \
  -H "Content-Type: application/json" \
  -d '{"password":"admin123"}' \
  -c /tmp/test-cookies.txt
# Expected: {"ok":true}

# Test admin check (authenticated)
curl -s http://localhost:3001/api/v1/admin/check -b /tmp/test-cookies.txt
# Expected: {"loggedIn":true}
```

- [ ] **Step 2: Test firmware upload via API**

```bash
# Create a dummy .bin file
echo "dummy firmware" > /tmp/test-firmware.bin

# Upload
curl -s -X POST http://localhost:3001/api/v1/admin/firmware/upload \
  -F "firmware=@/tmp/test-firmware.bin" \
  -b /tmp/test-cookies.txt
# Expected: {"ok":true,"name":"test-firmware.bin","size":15}

# List firmware
curl -s http://localhost:3001/api/v1/admin/firmware -b /tmp/test-cookies.txt
# Expected: includes test-firmware.bin

# Clean up
curl -s -X DELETE http://localhost:3001/api/v1/admin/firmware/test-firmware.bin -b /tmp/test-cookies.txt
curl -s -X POST http://localhost:3001/api/v1/admin/logout -b /tmp/test-cookies.txt
rm -f /tmp/test-firmware.bin /tmp/test-cookies.txt
```

- [ ] **Step 3: Commit any fixes if needed**

---

### Implementation Order

```
Task 1  → Remove .bin from user upload (quick win)
Task 2  → Install express-session
Task 3  → Admin auth middleware
Task 4  → Admin API routes
Task 5  → Admin login page
Task 6  → Admin sidebar + firmware manager
Task 7  → Admin page (Next.js)
Task 8  → CLI upload script
Task 9  → Redesign firmware-update.tsx
Task 10 → Integration verification
```

Tasks 2-7 are sequential (each depends on the previous). Tasks 1, 8, and 9 can run in parallel with the others if using subagents.
