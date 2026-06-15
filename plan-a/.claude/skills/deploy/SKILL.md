---
name: deploy
description: Use when the user wants to deploy plan-a to the production servers (domestic 124.222.157.77 or Silicon Valley 43.135.183.44), or says "部署", "推送", "上线", "更新服务器"
---

# Plan-A 部署

构建前端 + 推送代码到两台生产服务器。

## 服务器

| 名称 | IP | 用户 | 域名 |
|------|-----|------|------|
| 国内 | 124.222.157.77 | root | ereader.fun |
| 硅谷 | 43.135.183.44 | ubuntu | 43.135.183.44 |

密码统一用 `123123xxxL`。SSH 密钥不可用（未配置），必须走密码认证。

## 部署步骤

### 1. 构建前端

```bash
cd plan-a && npm run build
```

### 2. 部署到两台服务器

```bash
python deploy.py
```

`deploy.py` 做的事：
- 通过 paramiko + SFTP 上传 `server/` 和 `public/` 文件
- 自动创建缺失的远程目录
- kill 旧 Node 进程 → 重启
- 两台服务器串行执行

### 3. 验证

```bash
curl -sk https://ereader.fun/api/v1/devices/SN001/books | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['books']), 'books')"
curl -s http://43.135.183.44/api/v1/devices/SN001/books | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['books']), 'books')"
```

## 只部署一台

需要时，用 `deploy.py` 中的单台服务器连接代码：

```python
import paramiko
# 国内
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('124.222.157.77', username='root', password='123123xxxL', timeout=15)

# 硅谷
c.connect('43.135.183.44', username='ubuntu', password='123123xxxL', timeout=15)
```

## 目录映射

| 本地 | 远程 |
|------|------|
| `plan-a/server/` | `/opt/plan-a/server/` |
| `plan-a/public/` | `/opt/plan-a/public/` |
| 进程 | `node /opt/plan-a/server/index.js` |
| 端口 | `0.0.0.0:3001` |

## 常见问题

| 问题 | 原因 | 处理 |
|------|------|------|
| `EADDRINUSE` | 旧进程未释放端口 | `pkill -9 -f` 后 sleep 2 再启动 |
| 公网 404 | Nginx 未转发 / 域名不匹配 | 检查 `sites-enabled/ereader`，`proxy_pass http://127.0.0.1:3001` |
| `Authentication failed` | 用户名不对 | 国内用 `root`，硅谷用 `ubuntu` |
| API 返回缺字段 | 旧进程未死透 | `pkill -9` 确保无残留再重启 |
| SFTP `No such file` | 子目录不存在 | `mkdir -p` 创建后再传 |

## paramiko 依赖

如果 `import paramiko` 报错：

```bash
pip install paramiko
```
