#!/usr/bin/env bash
# 洁丰洗衣 · 日常更新一键部署（首次部署用 bootstrap.sh，之后更新用这个）
# 用法（在服务器项目目录执行）：
#   bash scripts/deploy.sh            # git 仓库部署：拉最新代码 + 全量更新（私有仓库 origin 见 README）
#   bash scripts/deploy.sh --no-git   # 手动传代码（宝塔文件/ftp 上传 zip 覆盖）：跳过 git pull
# 回滚：git checkout <上一个 tag> && npm run build && pm2 reload ecosystem.config.js
set -e
cd "$(dirname "$0")/.."

if [ "$1" != "--no-git" ]; then
  echo "==> 拉取最新代码（只允许快进；服务器上若有本地改动会停在这里，不会自动合并）"
  git pull --ff-only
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

echo "==> 重载 PM2（单实例，中断约 1-3 秒）"
pm2 reload ecosystem.config.js || pm2 start ecosystem.config.js
pm2 save

echo ""
echo "==> 健康检查"
sleep 3
curl -fsS http://127.0.0.1:3000/api/health && echo "" || { echo "健康检查失败，查看日志: pm2 logs jiefeng-server"; exit 1; }

echo "==> 门店后台静态资源冒烟（staff.html 与其引用的 React 入口必须可达且不被浏览器长期缓存）"
BASE=http://127.0.0.1:3000
html_cc=$(curl -sI "$BASE/staff.html" | tr -d '\r' | awk 'tolower($1)=="cache-control:"{print $2}')
[ "$html_cc" = "no-cache" ] || { echo "staff.html 缓存头异常: '${html_cc}'（期望 no-cache）"; exit 1; }
fail=0
for src in $(grep -o 'staff-components/[A-Za-z0-9_.-]*' public/staff.html | sort -u); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/$src")
  [ "$code" = "200" ] || { echo "  缺失: /$src → $code"; fail=1; }
done
[ "$fail" = "0" ] && echo "  staff.html no-cache ✔，$(grep -o 'staff-components/[A-Za-z0-9_.-]*' public/staff.html | sort -u | wc -l) 个组件文件全部 200 ✔" || { echo "静态资源冒烟失败（检查 npm run build 是否包含 build:staff-ui）"; exit 1; }

echo "✅ 更新完成"
