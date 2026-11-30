/**
 * 商品/团购种子数据
 * 用途：1) 无数据库时内存模式直接返回；2) 后续 prisma seed 脚本复用同一份数据。
 * 价格统一用分（fen），避免浮点误差；小程序端展示时 /100。
 */

export interface ProductSeed {
  id: string;
  category: string;
  name: string;
  desc: string;
  icon: string; // 列表图标（emoji 占位，后续替换为 image URL）
  priceFen: number;
  cycleText: string;
  sort: number;
}

export interface GroupSeed {
  id: string;
  name: string;
  icon: string;
  priceFen: number;
  originalFen: number;
  ruleText: string; // 覆盖内容 + 有效期的展示文案（结构化规则在 coverSpec/rulesJson）
  validTo: string; // ISO 日期
  pieces: number; // 套餐覆盖件数（券面展示与核销依据）
  sold: number; // 销量（排序展示用）
  hot: boolean;
  soldout: boolean;
  sort: number;
}

export const PRODUCT_SEEDS: ProductSeed[] = [
  { id: 'p1', category: '干洗', name: '羽绒服（短款）', desc: '含去渍预处理，高端面料护理', icon: '🧥', priceFen: 4200, cycleText: '约 3 天', sort: 1 },
  { id: 'p2', category: '干洗', name: '羊绒/毛呢大衣', desc: '低温干洗，防缩水变形', icon: '🧥', priceFen: 6800, cycleText: '约 4 天', sort: 2 },
  { id: 'p3', category: '干洗', name: '西装外套', desc: '肩部定型，含熨烫', icon: '👔', priceFen: 3500, cycleText: '约 2 天', sort: 3 },
  { id: 'p4', category: '水洗', name: '衬衫', desc: '领口袖口重点去渍', icon: '👕', priceFen: 1500, cycleText: '约 2 天', sort: 4 },
  { id: 'p5', category: '水洗', name: '休闲裤/牛仔裤', desc: '常规水洗', icon: '👖', priceFen: 2000, cycleText: '约 2 天', sort: 5 },
  { id: 'p6', category: '熨烫', name: '整烫定型（件）', desc: '蒸汽整烫', icon: '🧺', priceFen: 1000, cycleText: '约 1 天', sort: 6 },
];

export const GROUP_SEEDS: GroupSeed[] = [
  { id: 'g1', name: '日常衣物任洗 3 件套餐', icon: '🧼', priceFen: 5900, originalFen: 9000, ruleText: '羽绒服/皮衣不适用 · 有效期至2027-03-31', validTo: '2027-03-31', pieces: 3, sold: 326, hot: true, soldout: false, sort: 1 },
  { id: 'g2', name: '羽绒服清洗 2 件套餐', icon: '🧥', priceFen: 7900, originalFen: 11000, ruleText: '长短款通用 · 有效期至2027-01-31', validTo: '2027-01-31', pieces: 2, sold: 158, hot: false, soldout: false, sort: 2 },
  { id: 'g3', name: '衬衫水洗 5 件套餐', icon: '👔', priceFen: 3900, originalFen: 6000, ruleText: '仅限衬衫 · 有效期至2027-06-30', validTo: '2027-06-30', pieces: 5, sold: 89, hot: false, soldout: true, sort: 3 },
];
