# 洁丰洗衣 · 自有后端（jiefeng-server）

技术栈：Node.js ≥ 22.12（Vite 7 的要求；线上为 Node 24）+ NestJS 10 + Prisma + MySQL 8 + React 19（门店后台 `public/staff.html` 的组件，源码 `staff-ui/*.jsx`）。
部署目标：宝塔面板服务器（PM2 常驻 + Nginx 反向代理 + HTTPS）。门店后台由本服务直接以静态文件提供（`/staff.html`），不是独立站点。

## 目录

```
jiefeng-server/
├── prisma/schema.prisma   # 数据模型（MySQL）
├── src/
│   ├── main.ts            # 入口：127.0.0.1:3000，全局 /api 前缀，服务端校验管道，public/ 静态资源与缓存头
│   ├── app.module.ts
│   └── health/            # GET /api/health 健康检查
├── public/                # 门店后台：staff.html（经典脚本 + 业务逻辑）、staff-ui.css、staff-components/（React 构建产物，已入库）
├── staff-ui/              # React 组件源码，`npm run build:staff-ui` 产出 public/staff-components/
├── scripts/               # 验收脚本 + bootstrap.sh（首次部署）+ deploy.sh（日常更新）
├── .env.example           # 环境变量模板（复制为 .env 填写；.env 不入库不外发）
└── package.json
```

## 本地开发

```bash
npm install
cp .env.example .env        # 填写 DATABASE_URL（不填则内存模式，仅限开发）
npm run prisma:migrate      # 建表
npm run start:dev           # http://127.0.0.1:3000/api/health
```

浏览器验收（Puppeteer 驱动本机 Chrome，只用隔离的内存后端，不碰数据库）：

```bash
node scripts/check-offline-orders.cjs --serve    # 213 项 HTTP；末行给出 http://127.0.0.1:<port>/staff.html
node scripts/check-offline-web.cjs  <url>        # 订单 / 衣物 / 统计等
node scripts/check-member-web.cjs   <url>        # 会员工作区
node scripts/check-tabs-web.cjs     <url>        # 已迁 React 的六个页签（redeem / marketing / team / ext / content / catalog）
```

## 发布流程

### 代码到服务器（二选一）

| 方式 | 做法 | 适用 |
|---|---|---|
| **私有仓库（推荐）** | 在 Gitee / GitHub 建私有仓库，本机 `git remote add origin <url> && git push -u origin main`；服务器项目目录 `git remote add origin <url>`（部署密钥或 HTTPS 凭据），之后 `bash scripts/deploy.sh` | 每次发布可追溯、可回滚 |
| **zip 上传** | 本机 `git archive -o jiefeng.zip HEAD`，宝塔文件管理上传到 `/www/wwwroot/jiefeng-server` 覆盖解压，`bash scripts/deploy.sh --no-git` | 没配仓库时；无法回滚到精确版本，需自己留上一版 zip |

### 首次部署

1. 宝塔面板 → 软件商店：安装 **Node.js 版本管理器（选 Node 22 或 24）**、**MySQL 8**、**PM2 管理器**、**Nginx**。
2. 宝塔 → 数据库：建库名 `jiefeng`、用户 `jiefeng`、强密码。
3. 代码到服务器（见上表），然后：
   ```bash
   cd /www/wwwroot/jiefeng-server
   bash scripts/bootstrap.sh '数据库密码'   # 建 .env（自动生成密钥）→ npm ci → prisma generate → db push → build → seed → pm2 start
   ```
4. 宝塔 → 网站 → 添加站点：绑定已备案域名 → 反向代理到 `http://127.0.0.1:3000`。
5. 宝塔 → SSL：申请 Let's Encrypt 免费证书并强制 HTTPS。
6. 微信公众平台 → 开发管理 → 开发设置 → 服务器域名：request/uploadFile/downloadFile 均填 `https://你的域名`。
7. 验证：`curl https://你的域名/api/health` 返回 `{"ok":true}`；手机打开 `https://你的域名/staff.html`，输入 `.env` 里的 `STAFF_KEY`。

### 日常更新

```bash
# 本机：发布前门禁（全绿才打 tag）
node scripts/check-offline-orders.cjs --serve      # 另开终端记下 url
node scripts/check-offline-web.cjs  <url>
node scripts/check-member-web.cjs   <url>
node scripts/check-tabs-web.cjs     <url>
git tag v$(date +%Y%m%d)-N

# 服务器
bash scripts/deploy.sh            # git pull --ff-only → npm ci → prisma generate → db push → build → seed → pm2 reload → 健康检查 + 静态资源冒烟
```

`deploy.sh` 的冒烟会检查 `/staff.html` 带 `Cache-Control: no-cache`，且它引用的 25 个 `staff-components/*` 全部 200——这是 React 化后的必要检查：构建会删除旧 hash chunk，若浏览器沿用了被缓存的旧入口，对应页签会空白，所以 HTML 与入口一律 `no-cache`，只有带 hash 的 chunk 长期缓存（见 `src/main.ts`）。

### 回滚

```bash
git checkout <上一个 tag> && npm run build && pm2 reload ecosystem.config.js
```
`prisma db push` 只前进不后退：若本次发布改了 `prisma/schema.prisma`，回滚代码前先确认表结构兼容，或在宝塔里恢复数据库备份。纯前端 / 纯接口改动（不碰 schema）可直接回滚。

## 安全边界（重要）

- `WECHAT_APPSECRET`、微信支付密钥/证书**只存在于服务器 `.env` 与 `certs/`**，绝不进入小程序代码、日志、文档。
- 小程序登录：小程序端 `wx.login()` 拿 code → 本服务用 AppSecret 换取 openid → 签发登录态。**不信任客户端传来的 openid**。
- 所有金额、库存、券状态、订单归属在服务端校验；支付回调验签后才更新订单。
- `.env`、`certs/` 已列入 .gitignore（如用 Git）。

## 当前状态

- [x] 骨架（健康检查 + 数据模型）
- [ ] 微信登录（code2session）
- [ ] 商品/团购/装修只读接口
- [ ] 订单与购物车
- [ ] 微信支付下单/回调/退款
- [ ] 券资产与核销
- [x] 门店 Web 后台 `/staff.html`（由本服务静态提供；页面组件已迁移为 React，业务逻辑仍在 `staff.html` 经典脚本）
