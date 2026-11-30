#!/usr/bin/env bash
# 洁丰洗衣 · 宝塔首次一键部署
# 用法：
#   bash scripts/bootstrap.sh 数据库密码
# 例：bash scripts/bootstrap.sh 'Jiefeng#2026'
# 做的事：建 .env（自动生成三把密钥）→ 装依赖 → 建表 → 种子数据 → 编译 → PM2 启动
set -e
cd "$(dirname "$0")/.."

DB_PASS="${1:-}"
if [ -z "$DB_PASS" ]; then
  echo "用法: bash scripts/bootstrap.sh 数据库密码"
  echo "（密码是宝塔里创建 jiefeng 数据库时设的那个；还没建库请先在宝塔「数据库」里建）"
  exit 1
fi

# ---------- 1. .env ----------
if [ -f .env ]; then
  echo "✔ .env 已存在，跳过创建（如需重建请先删除）"
else
  gen() { node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"; }
  cat > .env <<EOF
DATABASE_URL="mysql://jiefeng:${DB_PASS}@127.0.0.1:3306/jiefeng"
PORT=3000
WECHAT_APPID=wx2d0d7493e5b45cdd
AUTH_TOKEN_SECRET=$(gen)
STAFF_KEY=$(gen)
QR_SECRET=$(gen)
NODE_ENV=development
EOF
  chmod 600 .env
  echo "✔ .env 已创建（密钥已自动生成；STAFF_KEY 见文件，发给店员用于核销台登录）"
fi

# ---------- 2. 依赖与构建 ----------
echo "==> 安装依赖"
npm ci --no-audit --no-fund

echo "==> 生成 Prisma Client"
npx prisma generate

echo "==> 同步数据库表结构"
npx prisma db push

echo "==> 编译"
npm run build

echo "==> 写入种子数据"
npm run seed

# ---------- 3. PM2 启动 ----------
echo "==> 启动服务"
pm2 delete jiefeng-server 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save

echo ""
echo "==> 健康检查"
sleep 3
curl -fsS http://127.0.0.1:3000/api/health && echo "" || { echo "健康检查失败，查看日志: pm2 logs jiefeng-server"; exit 1; }

echo ""
echo "✅ 部署完成"
echo "   门店核销台: http://服务器IP:3000/staff.html"
echo "   门店密钥(STAFF_KEY): $(grep '^STAFF_KEY=' .env | cut -d= -f2)"
echo "   常用命令: pm2 logs jiefeng-server / pm2 restart jiefeng-server"
