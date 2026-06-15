#!/usr/bin/env python3
"""Plan-A 部署脚本 — 构建产物推送到生产服务器"""
import paramiko
import os, sys

# 服务器配置
SERVERS = [
    {'name': 'domestic', 'host': '124.222.157.77', 'user': 'root', 'pass': '123123xxxL'},
    {'name': 'silicon',   'host': '43.135.183.44',   'user': 'ubuntu', 'pass': '123123xxxL'},
]

# 路径 — 基于脚本所在位置
BASE = os.path.dirname(os.path.abspath(__file__))
LOCAL_SERVER = os.path.join(BASE, 'plan-a', 'server')
LOCAL_PUBLIC = os.path.join(BASE, 'plan-a', 'public')
REMOTE_ROOT = '/opt/plan-a'


def deploy(host, user, password, name):
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(host, username=user, password=password, timeout=15)

    print(f'--- {name} ({host}) ---')

    # Kill existing
    c.exec_command('pkill -9 -f "node /opt/plan-a/server/index.js" 2>/dev/null; sleep 2')
    print('  Stopped')

    # Upload server files
    sftp = c.open_sftp()
    count = 0
    for root, dirs, files in os.walk(LOCAL_SERVER):
        for f in files:
            if 'node_modules' in root or '.git' in root:
                continue
            local_path = os.path.join(root, f)
            rel_path = os.path.relpath(local_path, LOCAL_SERVER).replace('\\', '/')
            remote_path = f'{REMOTE_ROOT}/server/{rel_path}'
            remote_dir = '/'.join(remote_path.split('/')[:-1])
            try:
                sftp.put(local_path, remote_path)
            except:
                c.exec_command(f'mkdir -p {remote_dir}')
                sftp.put(local_path, remote_path)
            count += 1
    sftp.close()
    print(f'  Server: {count} files')

    # Upload public files
    sftp2 = c.open_sftp()
    count2 = 0
    for root, dirs, files in os.walk(LOCAL_PUBLIC):
        for f in files:
            local_path = os.path.join(root, f)
            rel_path = os.path.relpath(local_path, LOCAL_PUBLIC).replace('\\', '/')
            remote_path = f'{REMOTE_ROOT}/public/{rel_path}'
            remote_dir = '/'.join(remote_path.split('/')[:-1])
            try:
                sftp2.put(local_path, remote_path)
            except:
                c.exec_command(f'mkdir -p {remote_dir}')
                sftp2.put(local_path, remote_path)
            count2 += 1
    sftp2.close()
    print(f'  Public: {count2} files')

    # Restart
    c.exec_command(f'cd {REMOTE_ROOT}/server && nohup node index.js > /tmp/ereader.log 2>&1 &')
    c.exec_command('sleep 3')

    # Verify
    stdin, stdout, stderr = c.exec_command('curl -s http://127.0.0.1:3001/api/v1/devices/SN001/books')
    out = stdout.read().decode('utf-8', errors='replace')
    ok = 'file_type' in out
    print(f'  Verify: {"OK" if ok else "FAILED"}')

    c.close()
    print()


if __name__ == '__main__':
    target = sys.argv[1] if len(sys.argv) > 1 else None

    for s in SERVERS:
        if target and s['name'] != target:
            continue
        try:
            deploy(s['host'], s['user'], s['pass'], s['name'])
        except Exception as e:
            print(f'--- {s["name"]} FAILED: {e} ---\n')

    print('All done!\n')
