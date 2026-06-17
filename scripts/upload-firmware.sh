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
