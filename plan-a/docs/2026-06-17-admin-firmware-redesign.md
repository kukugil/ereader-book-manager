# 管理后台 + 固件上传 & 固件更新页面重设计

**日期：** 2026-06-17
**状态：** 已确认，待实施

## 背景

两个关联需求：

1. **固件上传方式改进** — 当前管理员通过 `scp` 命令将 `.bin` 文件传到服务器 `/opt/plan-a/firmware/`，过程不直观、需要终端访问
2. **固件更新页面重设计** — 用户扫码后看到的固件更新 UI 太简陋，与 setup-guide 等页面的设计风格脱节

---

## 需求 1：管理后台 + CLI 固件上传

### 方案

**网页管理后台**（日常使用） + **CLI 脚本**（自动化/CI），Session 密码登录保护。

### 认证

- `express-session` + cookie-based session
- 密码存储在 `ADMIN_PASSWORD` 环境变量，默认 `admin123`
- 中间件 `admin-auth.js` 拦截所有 `/api/v1/admin/*` 请求（除 login）

### 后端新增

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/v1/admin/login` | POST | `{ password }` → session |
| `/api/v1/admin/logout` | POST | 销毁 session |
| `/api/v1/admin/check` | GET | 返回 `{ loggedIn: bool }` |
| `/api/v1/admin/firmware` | GET | 列出固件仓库所有 `.bin` 文件 |
| `/api/v1/admin/firmware/upload` | POST | multipart 上传，仅 `.bin` |
| `/api/v1/admin/firmware/:name` | DELETE | 删除固件文件 |

### 前端新增

```
frontend/app/admin/
├── page.tsx          — 入口，根据登录状态显示 login 或 dashboard
├── layout.tsx        — 管理后台框架（侧边栏 + 内容区，不套用主页 Header）
components/
├── admin-login.tsx   — 密码输入框 + 登录按钮
├── admin-sidebar.tsx — 侧边栏导航（固件管理、设备列表占位、退出）
└── firmware-manager.tsx — 固件上传拖拽区 + 已上传固件列表（名称/大小/日期/删除）
```

### CLI 脚本

`scripts/upload-firmware.sh`：
- 接受参数：固件文件路径、服务器地址
- 通过 curl POST 到 `/api/v1/admin/firmware/upload`
- 从环境变量或参数读取 admin 密码

### 数据流

```
本地 .bin 文件
    │
    ├──[网页]─→ 拖拽到 /admin → POST /api/v1/admin/firmware/upload
    │                                    │
    └──[CLI]──→ upload-firmware.sh ──────┘
                                          │
                                    multer 保存
                                          │
                              /opt/plan-a/firmware/
                                    │
                          GET /devices/:sn/firmware
                                    │
                          用户扫码 → 固件页面 → 推送
```

---

## 需求 2：固件更新页面重设计

### 设计方向

**A 的配色 × B 的形式**（融合方案）：
- 延续 setup-guide 的彩色步骤徽章体系（绿色/橙色）
- 单卡居中布局（max-w-[460px]），手机优先
- 统计小方块展示元数据

### 页面结构

```
┌──────────────────────────────────┐
│         🔌 (pixel SVG)           │
│         固件更新                  │
│      设备 SN: E6S-ABC123         │
├──────────────────────────────────┤
│ ┃ STEP 1  检查固件版本           │  ← 绿色左边框 + 绿色徽章
│ ┃ 确认以下固件是否为最新版本      │
│                                  │
│     📦 firmware_v2.1.3.bin       │
│     ┌──────────┐ ┌──────────┐    │
│     │  2.4 MB  │ │ 06/15    │    │  ← 统计小方块
│     └──────────┘ └──────────┘    │
│                                  │
│ ┃ STEP 2  推送到设备             │  ← 橙色左边框 + 橙色徽章
│ ┃ 固件将通过蓝牙传输到阅读器      │
│                                  │
│   [ 🔄 一键更新固件 ]            │  ← 全宽黑色 pixel-button
│   请确保手机蓝牙已连接阅读器       │
└──────────────────────────────────┘
```

### 状态覆盖

- **Loading**：加载骨架/文字提示
- **Ready**：STEP 1 + STEP 2 完整展示
- **Pushing**：按钮 disabled + "推送中…" 文字
- **Done**：绿色 `✓ DONE` 徽章，统计方块显示"已推送"
- **Empty**：居中图标 + "暂无可用固件" + 刷新按钮
- **Error**：错误信息 + 重试按钮

### 设计细节

- 使用 SVG pixel 图标替代 emoji（参考 upload-tab 的图标风格）
- 四角装饰边框（复用 upload-tab 的装饰角 CSS）
- 彩色左边框 4px，匹配徽章颜色
- 统计方块背景 `#f8f6f0`，居中数值
- 桌面端 `sm:` 断点下卡片稍微放宽，保持单栏
- 移动端全宽显示，padding 缩减

---

## 实施范围

### 本次迭代

1. 后端 `admin.js` 路由 + `admin-auth.js` 中间件
2. 前端管理后台（admin layout + login + firmware-manager）
3. CLI 脚本 `upload-firmware.sh`
4. 固件更新页面重设计 `firmware-update.tsx`
5. 从用户上传入口移除 `.bin` 支持（server/config.js + upload-tab.tsx）

### 不做

- 设备列表、设备管理等功能（侧边栏预留占位）
- 管理员密码修改功能
- 固件版本自动检测/对比
