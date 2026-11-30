#!/usr/bin/env bash
# 洁丰洗衣 · 日常更新一键部署（首次部署用 bootstrap.sh，之后更新用这个）
# 用法：
#   bash scripts/deploy.sh            # git 仓库部署：拉最新代码 + 全量更新
#   bash scripts/deploy.sh --no-git   # 手动传代码（宝塔文件/ftp）：跳过 git pull
set -e
cd "$(dirname "$0")/.."

if [ "$1" != "--no-git" ]; then
  echo "==> 拉取最新代码"
  git pull
fi

echo "==> 安装依赖"
npm ci --no-audit --no-fund

echo "==> 生成 Prisma Client"
npx prisma generate

echo "==> 同步数据库表结构（仅结构变更时生效）"
npx prisma db push

echo "==> 编译"
npm run build

echo "==> 同步种子数据（幂等）"
npm run seed

echo "==> 零停机重载"
pm2 reload ecosystem.config.js || pm2 start ecosystem.config.js
pm2 save

echo ""
echo "==> 健康检查"
sleep 3
curl -fsS http://127.0.0.1:3000/api/health && echo "" || { echo "健康检查失败，查看日志: pm2 logs jiefeng-server"; exit 1; }

echo "✅ 更新完成"
