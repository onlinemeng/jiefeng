/**
 * 首次部署种子脚本：把 src/catalog/seed.data.ts 的商品/团购写入数据库。
 * 用法（服务器上，先 npm run build 再执行）：
 *   node prisma/seed.js   （或 npm run seed）
 * 幂等：按固定 id upsert，重复执行不会产生重复数据。
 */
require('dotenv').config(); // 独立进程不会经 NestJS ConfigModule，需自行加载 .env
const { PrismaClient } = require('@prisma/client');
const { PRODUCT_SEEDS, GROUP_SEEDS } = require('../dist/catalog/seed.data');

const prisma = new PrismaClient();

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('未配置 DATABASE_URL，种子脚本仅用于数据库模式');
  }

  for (const p of PRODUCT_SEEDS) {
    await prisma.product.upsert({
      where: { id: p.id },
      // 已入库商品交给后台商品管理维护，部署种子不再覆盖门店编辑/上下架结果。
      update: {},
      create: {
        id: p.id,
        category: p.category,
        name: p.name,
        desc: p.desc,
        image: p.icon,
        priceFen: p.priceFen,
        cycleText: p.cycleText,
        status: 'on',
        sort: p.sort,
      },
    });
  }
  console.log(`商品：${PRODUCT_SEEDS.length} 条已写入`);

  for (const g of GROUP_SEEDS) {
    const data = {
      name: g.name,
      image: g.icon,
      priceFen: g.priceFen,
      originalFen: g.originalFen,
      coverSpec: { pieces: g.pieces, sold: g.sold },
      rulesJson: { ruleText: g.ruleText, hot: g.hot },
      validFrom: new Date(),
      validTo: new Date(g.validTo),
      stock: g.soldout ? 0 : -1,
      perUserLimit: 0,
      status: g.soldout ? 'soldout' : 'on',
      sort: g.sort,
    };
    await prisma.groupProduct.upsert({
      where: { id: g.id },
      // 已入库套餐交给后台商品管理维护，部署种子不再覆盖门店编辑/上下架结果。
      update: {},
      create: { id: g.id, ...data },
    });
  }
  console.log(`团购：${GROUP_SEEDS.length} 条已写入`);
}

main()
  .catch((e) => {
    console.error('种子数据写入失败：', e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
