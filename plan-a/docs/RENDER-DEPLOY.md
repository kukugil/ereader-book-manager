# Render.com 部署指南 — E-Reader Book Manager

## 项目概述

| 项目 | 值 |
|------|-----|
| 名称 | ereader-book-transfer |
| 运行时 | Node.js 20/22 |
| 入口 | `server/index.js` |
| 数据库 | SQLite (better-sqlite3, 有原生编译) |
| 静态文件 | `public/` (Next.js 静态导出 + 上传封面) |
| 默认端口 | `process.env.PORT` 或 3001 |

## 第一步：准备代码

确保项目结构如下（推送到 GitHub）：

```
ereader-book-transfer/
├── server/           # Express 后端
│   ├── index.js      # 入口
│   ├── app.js        # Express 配置
│   ├── config.js     # 配置
│   ├── db.js         # SQLite 数据库
│   ├── storage.js    # 文件存储
│   ├── manifest.js   # MCU manifest
│   ├── middleware.js
│   ├── cover.js      # 封面生成
│   ├── file-type.js  # 文件类型检测
│   └── routes/
│       ├── upload.js
│       └── device.js
├── public/           # 前端静态文件（构建产物 + 封面缓存）
├── package.json      # 根 package.json（重要！）
└── package-lock.json
```

**关键**：`package.json` 必须在项目根目录，含 `engines` 字段告诉 Render 用哪个 Node 版本。

```json
{
  "name": "ereader-book-transfer",
  "version": "1.0.0",
  "main": "server/index.js",
  "engines": {
    "node": ">=20.9.0 <24.0.0"
  },
  "scripts": {
    "start": "node server/index.js",
    "build": "npm --prefix frontend install && cd frontend && rm -rf out && npx next build && rm -rf ../public/* && cp -r out/* ../public/"
  },
  "dependencies": {
    "better-sqlite3": "11.7.0",
    "express": "^4.21.0",
    "express-session": "^1.19.0",
    "jszip": "^3.10.1",
    "multer": "^1.4.5-lts.1",
    "sharp": "0.33.5",
    "swagger-jsdoc": "^6.3.0",
    "swagger-ui-express": "^5.0.1",
    "uuid": "^10.0.0"
  }
}
```

## 第二步：Render Dashboard 创建服务

### 2.1 新建 Web Service

1. 登录 [dashboard.render.com](https://dashboard.render.com)
2. 点击 **New +** → **Web Service**
3. 连接你的 GitHub 仓库，选择项目

### 2.2 填写配置

| 字段 | 值 | 说明 |
|------|-----|------|
| **Name** | `ereader-book-manager` | 会生成 `xxx.onrender.com` |
| **Region** | `Singapore` | 亚洲用户延迟最低 |
| **Branch** | `main` | |
| **Root Directory** | 留空 | 或填 `plan-a`（如果代码在子目录） |
| **Runtime** | `Node` | |
| **Build Command** | `npm install` | |
| **Start Command** | `npm start` | 即 `node server/index.js` |
| **Instance Type** | `Starter` (512 MB RAM) | SQLite 对内存要求不高 |

### 2.3 添加磁盘（关键！）

SQLite 和无服务器不兼容——每次部署会重置文件系统。

| 字段 | 值 |
|------|-----|
| **Disk Name** | `data` |
| **Mount Path** | `/data` |
| **Size** | 1 GB（Starter 免费）足够存书和封面 |

### 2.4 环境变量

| Key | Value | 说明 |
|-----|-------|------|
| `PORT` | `3001` | Render 会覆盖这个，但你设默认值保底 |
| `STORAGE_OVERRIDE` | `/data` | **最关键！** 让数据库和文件存到持久磁盘 |
| `SESSION_SECRET` | 随机字符串 | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NODE_ENV` | `production` | |

## 第三步：验证部署

部署完成后，Render 会分配一个 URL，如 `https://ereader-book-manager.onrender.com`。

### 测试接口

```bash
# 检查 SN 状态
curl https://YOUR_APP.onrender.com/api/v1/devices/SN001/status

# 上传测试文件
curl -X POST https://YOUR_APP.onrender.com/api/v1/upload \
  -F "sn=SN001" \
  -F "files[]=@test.txt"
```

### 打开前端

浏览器访问 `https://YOUR_APP.onrender.com`，应该显示上传页面。

## 常见问题

### Q: 部署失败 —— `better-sqlite3` 编译报错

**原因**：`better-sqlite3` 需要 C++ 编译。Render 的 Node 环境自带编译工具，通常不会有问题。

**解决**：确保 `package.json` 的 `engines.node` 和 Render 运行时版本兼容。如果还失败，在 Build Command 中加一步：

```
npm install && npm rebuild better-sqlite3
```

### Q: 每次部署后数据库被清空

**原因**：没有挂载持久磁盘，或数据库路径不在磁盘上。

**解决**：
1. 确认 Render Dashboard → Disks 中已绑定 `/data` 路径
2. 确认环境变量 `STORAGE_OVERRIDE=/data` 已设置
3. 确认 `config.js` 中 `STORAGE_ROOT` 从环境变量读取正确

### Q: 上传的文件 404

**原因**：文件存储到了临时目录 `/var/data/` 而非持久磁盘 `/data/`。

**解决**：同上，设置 `STORAGE_OVERRIDE=/data`。

### Q: 免费实例休眠

Render 免费计划 15 分钟无请求后会休眠。下次请求需 **30-50 秒**冷启动。

**缓解方案**：
- 用 [UptimeRobot](https://uptimerobot.com) 每 5 分钟 ping 一次 `/api/v1/devices/SN001/status`
- 或升级到 Starter 计划（$7/月，不休眠）

### Q: 前端构建产物如何更新

前端用 Next.js 静态导出（`output: 'export'`），构建后产物放到 `public/` 目录，Express 直接托管。

**两种方式**：
1. **本地构建 + git 提交**：`npm run build` → `git add public/` → `git push`
2. **Render 构建**：在 Build Command 中加 `npm run build`

推荐方式 1（避免 Render 构建超时）。

### Q: 国内访问慢

Render Singapore 节点到国内延迟 80-200ms（视运营商而定）。

**更好的方案**：国内腾讯云服务器（见 [deploy skill](../.claude/skills/deploy/SKILL.md)）。
