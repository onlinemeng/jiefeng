# 洁丰洗衣 · 自有后端（jiefeng-server）

技术栈：Node.js 20 + NestJS 10 + Prisma + PostgreSQL 14+。
部署目标：宝塔面板服务器（PM2 常驻 + Nginx 反向代理 + HTTPS）。

## 目录

```
jiefeng-server/
├── prisma/schema.prisma   # 数据模型（P0 核心域，见模型注释）
├── src/
│   ├── main.ts            # 入口：127.0.0.1:3000，全局 /api 前缀，服务端校验管道
│   ├── app.module.ts
│   └── health/            # GET /api/health 健康检查
├── .env.example           # 环境变量模板（复制为 .env 填写；.env 不入库不外发）
└── package.json
```

## 本地开发

```bash
npm install
cp .env.example .env        # 填写 DATABASE_URL
npm run prisma:migrate      # 建表
npm run start:dev           # http://127.0.0.1:3000/api/health
```

## 宝塔部署步骤（首次）

1. 宝塔面板 → 软件商店：安装 **Node.js 版本管理器（选 Node 20）**、**PostgreSQL**（或 Docker 版）、**PM2 管理器**、**Nginx**。
2. PostgreSQL 建库：数据库名 `jiefeng`，用户 `jiefeng`，强密码。
3. 上传本目录到服务器（如 `/www/wwwroot/jiefeng-server`），执行：
   ```bash
   cd /www/wwwroot/jiefeng-server
   npm install --omit=dev
   npx prisma migrate deploy      # 首次建表
   npm run build
   pm2 start dist/main.js --name jiefeng-server
   pm2 save && pm2 startup
   ```
4. 宝塔 → 网站 → 添加站点：绑定已备案域名 → 反向代理到 `http://127.0.0.1:3000`。
5. 宝塔 → SSL：申请 Let's Encrypt 免费证书并强制 HTTPS。
6. 微信公众平台 → 开发管理 → 开发设置 → 服务器域名：
   request/uploadFile/downloadFile 均填 `https://你的域名`。
7. 验证：`curl https://你的域名/api/health` 返回 `{"ok":true}`。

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
- [ ] 门店 Web 后台（独立前端，静态部署到宝塔站点）
