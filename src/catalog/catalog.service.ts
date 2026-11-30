import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { PRODUCT_SEEDS, GROUP_SEEDS } from './seed.data';
import { CreateGroupDto, CreateProductDto, UpdateGroupDto, UpdateProductDto } from './catalog-admin.dto';

type ProductRecord = {
  id: string;
  category: string;
  name: string;
  desc: string;
  image: string;
  priceFen: number;
  cycleText: string;
  detailText: string;
  detailSections: Record<string, string>;
  status: 'on' | 'off';
  sort: number;
  createdAt?: string;
  updatedAt?: string;
};

type GroupRecord = {
  id: string;
  name: string;
  image: string;
  priceFen: number;
  originalFen: number;
  pieces: number;
  ruleText: string;
  validTo: string;
  stock: number;
  perUserLimit: number;
  sold: number;
  hot: boolean;
  status: 'on' | 'off' | 'soldout';
  detailText: string;
  detailSections: Record<string, string>;
  sort: number;
  createdAt?: string;
  updatedAt?: string;
};

@Injectable()
export class CatalogService {
  /** 开发内存模式商品库：与数据库模式走同一套管理逻辑，后台改动立即影响小程序 */
  private readonly memProducts = new Map<string, ProductRecord>(
    PRODUCT_SEEDS.map((p) => [
      p.id,
      {
        id: p.id,
        category: p.category,
        name: p.name,
        desc: p.desc,
        image: p.icon,
        priceFen: p.priceFen,
        cycleText: p.cycleText,
        detailText: '',
        detailSections: this.productSectionDefaults(),
        status: 'on',
        sort: p.sort,
      },
    ]),
  );

  private readonly memGroups = new Map<string, GroupRecord>(
    GROUP_SEEDS.map((g) => [
      g.id,
      {
        id: g.id,
        name: g.name,
        image: g.icon,
        priceFen: g.priceFen,
        originalFen: g.originalFen,
        pieces: g.pieces,
        ruleText: g.ruleText,
        validTo: g.validTo,
        stock: g.soldout ? 0 : -1,
        perUserLimit: 0,
        sold: g.sold,
        hot: g.hot,
        status: g.soldout ? 'soldout' : 'on',
        detailText: '',
        detailSections: this.groupSectionDefaults(),
        sort: g.sort,
      },
    ]),
  );

  constructor(private readonly prisma: PrismaService) {}

  /** 小程序商品列表：只返回上架商品，价格单位为分 */
  async listProducts(cat?: string) {
    if (!this.prisma.enabled) {
      return [...this.memProducts.values()]
        .filter((p) => p.status === 'on' && (!cat || p.category === cat))
        .sort((a, b) => a.sort - b.sort)
        .map((p) => this.toProductDto(p));
    }
    const rows = await this.prisma.product.findMany({
      where: { status: 'on', ...(cat ? { category: cat } : {}) },
      orderBy: { sort: 'asc' },
    });
    return rows.map((r) => this.toProductDto(this.fromPrismaProduct(r)));
  }

  /** 小程序商品详情：下架商品对顾客不可见 */
  async getProduct(id: string) {
    const product = await this.findProduct(id);
    if (!product || product.status !== 'on') throw new NotFoundException('商品不存在或已下架');
    return this.toProductDto(product, true);
  }

  /** 小程序团购列表：上架和售罄可见，下架隐藏；售罄排最后 */
  async listGroups() {
    if (!this.prisma.enabled) {
      return [...this.memGroups.values()]
        .filter((g) => g.status !== 'off')
        .sort((a, b) => Number(this.isSoldout(a)) - Number(this.isSoldout(b)) || a.sort - b.sort)
        .map((g) => this.toGroupDto(g));
    }
    const rows = await this.prisma.groupProduct.findMany({
      where: { status: { in: ['on', 'soldout'] } },
      orderBy: { sort: 'asc' },
    });
    return rows
      .map((r) => this.toGroupDto(this.fromPrismaGroup(r)))
      .sort((a, b) => Number(a.soldout) - Number(b.soldout));
  }

  /** 小程序套餐详情：下架不可见；售罄仍可查看但不可购买 */
  async getGroup(id: string) {
    const group = await this.findGroup(id);
    if (!group || group.status === 'off') throw new NotFoundException('套餐不存在或已下架');
    return this.toGroupDto(group, true);
  }

  /** 门店后台商品列表（含下架） */
  async listAdminProducts() {
    if (!this.prisma.enabled) {
      return [...this.memProducts.values()]
        .sort((a, b) => a.sort - b.sort)
        .map((p) => this.toAdminProductDto(p));
    }
    const rows = await this.prisma.product.findMany({ orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((r) => this.toAdminProductDto(this.fromPrismaProduct(r)));
  }

  async createProduct(dto: CreateProductDto) {
    const id = this.genId('p');
    const record: ProductRecord = {
      id,
      category: dto.category,
      name: dto.name,
      desc: dto.desc ?? '',
      image: dto.image || '🧺',
      priceFen: dto.priceFen,
      cycleText: dto.cycleText ?? '',
      detailText: dto.detailText ?? '',
      detailSections: this.mergeSections(this.productSectionDefaults(), dto.detailSections),
      status: 'on',
      sort: dto.sort ?? (await this.nextProductSort()),
    };
    if (this.prisma.enabled) {
      const row = await this.prisma.product.create({
        data: {
          id,
          category: record.category,
          name: record.name,
          desc: record.desc,
          image: record.image,
          priceFen: record.priceFen,
          cycleText: record.cycleText,
          detailJson: { text: record.detailText, sections: record.detailSections },
          status: record.status,
          sort: record.sort,
        },
      });
      return this.toAdminProductDto(this.fromPrismaProduct(row));
    }
    this.memProducts.set(id, record);
    return this.toAdminProductDto(record);
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const existing = await this.findProduct(id);
    if (!existing) throw new NotFoundException('商品不存在');

    if (this.prisma.enabled) {
      const data: any = {};
      if (dto.category !== undefined) data.category = dto.category;
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.desc !== undefined) data.desc = dto.desc;
      if (dto.image !== undefined) data.image = dto.image || '🧺';
      if (dto.priceFen !== undefined) data.priceFen = dto.priceFen;
      if (dto.cycleText !== undefined) data.cycleText = dto.cycleText;
      if (dto.detailText !== undefined || dto.detailSections !== undefined) {
        data.detailJson = {
          text: dto.detailText !== undefined ? dto.detailText : (dto.detailSections?.service !== undefined ? dto.detailSections.service : existing.detailText),
          sections: this.mergeSections(existing.detailSections, dto.detailSections),
        };
      }
      if (dto.sort !== undefined) data.sort = dto.sort;
      const row = await this.prisma.product.update({ where: { id }, data });
      return this.toAdminProductDto(this.fromPrismaProduct(row));
    }

    const merged: ProductRecord = {
      ...existing,
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.desc !== undefined ? { desc: dto.desc } : {}),
      ...(dto.image !== undefined ? { image: dto.image || '🧺' } : {}),
      ...(dto.priceFen !== undefined ? { priceFen: dto.priceFen } : {}),
      ...(dto.cycleText !== undefined ? { cycleText: dto.cycleText } : {}),
      ...(dto.detailText !== undefined ? { detailText: dto.detailText } : {}),
      ...(dto.detailSections !== undefined ? {
        detailText: dto.detailText !== undefined ? dto.detailText : (dto.detailSections.service !== undefined ? dto.detailSections.service : existing.detailText),
        detailSections: this.mergeSections(existing.detailSections, dto.detailSections),
      } : {}),
      ...(dto.sort !== undefined ? { sort: dto.sort } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.memProducts.set(id, merged);
    return this.toAdminProductDto(merged);
  }

  async setProductStatus(id: string, status: 'on' | 'off') {
    const existing = await this.findProduct(id);
    if (!existing) throw new NotFoundException('商品不存在');
    if (this.prisma.enabled) {
      const row = await this.prisma.product.update({ where: { id }, data: { status } });
      return this.toAdminProductDto(this.fromPrismaProduct(row));
    }
    const merged = { ...existing, status, updatedAt: new Date().toISOString() };
    this.memProducts.set(id, merged);
    return this.toAdminProductDto(merged);
  }

  async deleteProduct(id: string) {
    const existing = await this.findProduct(id);
    if (!existing) throw new NotFoundException('商品不存在');
    if (this.prisma.enabled) await this.prisma.product.delete({ where: { id } });
    else this.memProducts.delete(id);
    return { ok: true };
  }

  /** 门店后台团购/套餐列表（含下架和售罄） */
  async listAdminGroups() {
    if (!this.prisma.enabled) {
      return [...this.memGroups.values()]
        .sort((a, b) => a.sort - b.sort)
        .map((g) => this.toAdminGroupDto(g));
    }
    const rows = await this.prisma.groupProduct.findMany({ orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((r) => this.toAdminGroupDto(this.fromPrismaGroup(r)));
  }

  async createGroup(dto: CreateGroupDto) {
    const id = this.genId('g');
    const record: GroupRecord = {
      id,
      name: dto.name,
      image: dto.image || '🧼',
      priceFen: dto.priceFen,
      originalFen: dto.originalFen ?? dto.priceFen,
      pieces: dto.pieces,
      ruleText: dto.ruleText ?? '',
      validTo: dto.validTo,
      stock: dto.stock ?? -1,
      perUserLimit: dto.perUserLimit ?? 0,
      sold: dto.sold ?? 0,
      hot: dto.hot ?? false,
      status: 'on',
      detailText: dto.detailText ?? dto.detailSections?.content ?? '',
      detailSections: this.mergeSections(this.groupSectionDefaults(), dto.detailSections),
      sort: dto.sort ?? (await this.nextGroupSort()),
    };
    if (this.prisma.enabled) {
      const row = await this.prisma.groupProduct.create({
        data: this.toPrismaGroupData(record, true),
      });
      return this.toAdminGroupDto(this.fromPrismaGroup(row));
    }
    this.memGroups.set(id, record);
    return this.toAdminGroupDto(record);
  }

  async updateGroup(id: string, dto: UpdateGroupDto) {
    const existing = await this.findGroup(id);
    if (!existing) throw new NotFoundException('套餐不存在');
    const merged: GroupRecord = {
      ...existing,
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.image !== undefined ? { image: dto.image || '🧼' } : {}),
      ...(dto.priceFen !== undefined ? { priceFen: dto.priceFen } : {}),
      ...(dto.originalFen !== undefined ? { originalFen: dto.originalFen } : {}),
      ...(dto.pieces !== undefined ? { pieces: dto.pieces } : {}),
      ...(dto.ruleText !== undefined ? { ruleText: dto.ruleText } : {}),
      ...(dto.validTo !== undefined ? { validTo: dto.validTo } : {}),
      ...(dto.stock !== undefined ? { stock: dto.stock } : {}),
      ...(dto.perUserLimit !== undefined ? { perUserLimit: dto.perUserLimit } : {}),
      ...(dto.sold !== undefined ? { sold: dto.sold } : {}),
      ...(dto.hot !== undefined ? { hot: dto.hot } : {}),
      ...(dto.detailText !== undefined ? { detailText: dto.detailText } : {}),
      ...(dto.detailSections !== undefined ? {
        detailText: dto.detailText !== undefined ? dto.detailText : (dto.detailSections.content !== undefined ? dto.detailSections.content : existing.detailText),
        detailSections: this.mergeSections(existing.detailSections, dto.detailSections),
      } : {}),
      ...(dto.sort !== undefined ? { sort: dto.sort } : {}),
      updatedAt: new Date().toISOString(),
    };

    if (this.prisma.enabled) {
      const row = await this.prisma.groupProduct.update({
        where: { id },
        data: this.toPrismaGroupData(merged, false),
      });
      return this.toAdminGroupDto(this.fromPrismaGroup(row));
    }
    this.memGroups.set(id, merged);
    return this.toAdminGroupDto(merged);
  }

  async setGroupStatus(id: string, status: 'on' | 'off' | 'soldout') {
    const existing = await this.findGroup(id);
    if (!existing) throw new NotFoundException('套餐不存在');
    if (this.prisma.enabled) {
      const row = await this.prisma.groupProduct.update({ where: { id }, data: { status } });
      return this.toAdminGroupDto(this.fromPrismaGroup(row));
    }
    const merged = { ...existing, status, updatedAt: new Date().toISOString() };
    this.memGroups.set(id, merged);
    return this.toAdminGroupDto(merged);
  }

  /** 购券成功后扣减可售库存，内存模式由调用方串行执行。 */
  async consumeGroupStock(id: string) {
    const group = await this.findGroup(id);
    if (!group || group.status !== 'on' || this.isSoldout(group)) throw new BadRequestException('套餐已下架或售罄');
    if (group.stock > 0) {
      const stock = group.stock - 1;
      if (this.prisma.enabled) {
        const { count } = await this.prisma.groupProduct.updateMany({ where: { id, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
        if (!count) throw new BadRequestException('该套餐已售罄');
        if (stock === 0) await this.prisma.groupProduct.update({ where: { id }, data: { status: 'soldout' } });
      } else {
        this.memGroups.set(id, { ...group, stock, status: stock === 0 ? 'soldout' : 'on' });
      }
    }
  }

  async deleteGroup(id: string) {
    const existing = await this.findGroup(id);
    if (!existing) throw new NotFoundException('套餐不存在');
    if (this.prisma.enabled) {
      // 团购券已售出后必须保留核销/退款追溯，不能直接物理删除套餐。
      const soldCount = await this.prisma.couponAsset.count({ where: { groupProductId: id } });
      if (soldCount > 0) {
        throw new BadRequestException('该套餐已有购买记录，请下架而不是删除');
      }
      await this.prisma.groupProduct.delete({ where: { id } });
    } else {
      this.memGroups.delete(id);
    }
    return { ok: true };
  }

  private async findProduct(id: string): Promise<ProductRecord | null> {
    if (!id) return null;
    if (this.prisma.enabled) {
      const row = await this.prisma.product.findUnique({ where: { id } });
      return row ? this.fromPrismaProduct(row) : null;
    }
    return this.memProducts.get(id) ?? null;
  }

  private async findGroup(id: string): Promise<GroupRecord | null> {
    if (!id) return null;
    if (this.prisma.enabled) {
      const row = await this.prisma.groupProduct.findUnique({ where: { id } });
      return row ? this.fromPrismaGroup(row) : null;
    }
    return this.memGroups.get(id) ?? null;
  }

  private fromPrismaProduct(r: any): ProductRecord {
    return {
      id: r.id,
      category: r.category,
      name: r.name,
      desc: r.desc ?? '',
      image: r.image || '🧺',
      priceFen: r.priceFen,
      cycleText: r.cycleText ?? '',
      detailText: this.readDetailText(r.detailJson),
      detailSections: this.productSectionsFromJson(r.detailJson, this.readDetailText(r.detailJson)),
      status: r.status,
      sort: r.sort,
      createdAt: r.createdAt?.toISOString?.(),
      updatedAt: r.updatedAt?.toISOString?.(),
    };
  }

  private fromPrismaGroup(r: any): GroupRecord {
    const cover = (r.coverSpec as any) || {};
    const rules = (r.rulesJson as any) || {};
    return {
      id: r.id,
      name: r.name,
      image: r.image || '🧼',
      priceFen: r.priceFen,
      originalFen: r.originalFen ?? r.priceFen,
      pieces: Number(cover.pieces) || 1,
      ruleText: rules.ruleText ?? '',
      validTo: r.validTo.toISOString().slice(0, 10),
      stock: r.stock,
      perUserLimit: r.perUserLimit,
      sold: Number(cover.sold) || 0,
      hot: Boolean(rules.hot),
      status: r.status,
      detailText: this.readDetailText(rules.detail),
      detailSections: this.groupSectionsFromJson(rules, this.readDetailText(rules.detail)),
      sort: r.sort,
      createdAt: r.createdAt?.toISOString?.(),
      updatedAt: r.updatedAt?.toISOString?.(),
    };
  }

  private toPrismaGroupData(g: GroupRecord, includeValidFrom: boolean): any {
    return {
      name: g.name,
      image: g.image,
      priceFen: g.priceFen,
      originalFen: g.originalFen,
      coverSpec: { pieces: g.pieces, sold: g.sold },
      rulesJson: { ruleText: g.ruleText, hot: g.hot, detail: { text: g.detailText }, sections: g.detailSections },
      ...(includeValidFrom ? { id: g.id, validFrom: new Date() } : {}),
      validTo: this.parseDate(g.validTo),
      stock: g.stock,
      perUserLimit: g.perUserLimit,
      status: g.status,
      sort: g.sort,
    };
  }

  private toProductDto(p: ProductRecord, includeDetail = false) {
    return {
      id: p.id,
      cat: p.category,
      name: p.name,
      desc: p.desc,
      icon: p.image,
      image: p.image,
      priceFen: p.priceFen,
      cycle: p.cycleText,
      ...(includeDetail ? {
        detailText: p.detailText || this.defaultProductDetail(p),
        detailSections: this.productSectionsForDisplay(p),
      } : {}),
    };
  }

  private toAdminProductDto(p: ProductRecord) {
    return { ...p, detailText: p.detailText, detailSections: this.productSectionsForDisplay(p) };
  }

  private toGroupDto(g: GroupRecord, includeDetail = false) {
    return {
      id: g.id,
      name: g.name,
      icon: g.image,
      image: g.image,
      priceFen: g.priceFen,
      originalFen: g.originalFen,
      rule: g.ruleText,
      validTo: g.validTo,
      pieces: g.pieces,
      sold: g.sold,
      hot: g.hot,
      stock: g.stock,
      perUserLimit: g.perUserLimit,
      soldout: this.isSoldout(g),
      expired: this.isExpired(g.validTo),
      ...(includeDetail ? {
        detailText: g.detailText || this.defaultGroupDetail(g),
        detailSections: this.groupSectionsForDisplay(g),
      } : {}),
    };
  }

  private toAdminGroupDto(g: GroupRecord) {
    return { ...g, soldout: this.isSoldout(g), detailText: g.detailText, detailSections: this.groupSectionsForDisplay(g) };
  }

  private isSoldout(g: GroupRecord) {
    return g.status === 'soldout' || g.stock === 0;
  }

  /** 有效期按自然日计算，validTo 当天 23:59:59 前均可购买/使用。 */
  private isExpired(date: string) {
    return new Date(`${date}T23:59:59.999`).getTime() < Date.now();
  }

  private defaultProductDetail(p: ProductRecord) {
    return [
      p.desc,
      `服务周期：${p.cycleText || '以门店确认为准'}`,
      '服务说明：收衣后逐件建档，按面料与污渍情况预处理，洗护完成后质检交付。',
      '价格说明：页面价格为单件标准价；特殊面料、奢侈品护理或严重污渍以门店确认为准。',
    ].filter(Boolean).join('\n');
  }

  private defaultGroupDetail(g: GroupRecord) {
    return [
      g.ruleText,
      `套餐内容：共 ${g.pieces} 件。`,
      `有效期至：${g.validTo}。`,
      '使用方式：购买后生成团购券，到店或预约取送时出示小程序核销码，由门店核销。',
      '适用范围与加价规则以券面说明和门店确认为准。',
    ].filter(Boolean).join('\n');
  }

  private productSectionDefaults(): Record<string, string> {
    return {
      service: '',
      flow: '收衣验衣：拍照建档\n分拣质检：确认差异\n专业洗护：按面料分类处理\n整烫包装：质检后包装\n预约送回：上门或到店自取',
      pricing: '展示价格为单件参考价，特殊材质、工艺或重度污渍可能产生附加费用，经确认后再处理。',
      notices: '奢侈品、古董级衣物请先联系客服评估。已严重缩水或破损的衣物可能无法完全恢复，门店会提前告知。',
    };
  }

  private groupSectionDefaults(): Record<string, string> {
    return {
      content: '',
      rules: '购买后生成团购券，到店或预约取送时出示核销码。每次使用件数及加购费用以门店核验结果为准。',
      stores: '',
    };
  }

  private mergeSections(defaults: Record<string, string>, value?: Record<string, string> | null) {
    const result = { ...defaults };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    Object.keys(defaults).forEach((key) => {
      if (value[key] === undefined) return;
      if (typeof value[key] !== 'string') throw new BadRequestException(`${key} 必须为文本`);
      if (value[key].length > 5000) throw new BadRequestException(`${key} 不能超过 5000 字`);
      result[key] = value[key];
    });
    return result;
  }

  private productSectionsFromJson(value: any, legacyText: string) {
    const sections = value && typeof value === 'object' && !Array.isArray(value) ? value.sections : null;
    const result = this.mergeSections(this.productSectionDefaults(), sections);
    if (!sections || typeof sections.service !== 'string') result.service = legacyText || result.service;
    return result;
  }

  private groupSectionsFromJson(value: any, legacyText: string) {
    const sections = value && typeof value === 'object' && !Array.isArray(value) ? value.sections : null;
    const result = this.mergeSections(this.groupSectionDefaults(), sections);
    if (!sections || typeof sections.content !== 'string') result.content = legacyText || result.content;
    if (!sections || typeof sections.rules !== 'string') result.rules = value?.ruleText || result.rules;
    return result;
  }

  private productSectionsForDisplay(p: ProductRecord) {
    const result = this.mergeSections(this.productSectionDefaults(), p.detailSections);
    if (result.service === '' && p.detailText) result.service = p.detailText;
    else if (!result.service) result.service = p.desc || '按衣物材质和实际情况提供专业洗护服务。';
    return result;
  }

  private groupSectionsForDisplay(g: GroupRecord) {
    const result = this.mergeSections(this.groupSectionDefaults(), g.detailSections);
    if (result.content === '' && g.detailText) result.content = g.detailText;
    else if (!result.content) result.content = `套餐包含 ${g.pieces} 件服务。`;
    if (!result.rules) result.rules = g.ruleText || this.groupSectionDefaults().rules;
    return result;
  }

  private readDetailText(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object' && typeof value.text === 'string') return value.text;
    return '';
  }

  private parseDate(date: string) {
    const d = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(d.getTime())) throw new BadRequestException('有效期格式无效');
    return d;
  }

  private async nextProductSort() {
    if (this.prisma.enabled) {
      const max = await this.prisma.product.aggregate({ _max: { sort: true } });
      return (max._max.sort ?? 0) + 1;
    }
    return [...this.memProducts.values()].reduce((max, p) => Math.max(max, p.sort), 0) + 1;
  }

  private async nextGroupSort() {
    if (this.prisma.enabled) {
      const max = await this.prisma.groupProduct.aggregate({ _max: { sort: true } });
      return (max._max.sort ?? 0) + 1;
    }
    return [...this.memGroups.values()].reduce((max, g) => Math.max(max, g.sort), 0) + 1;
  }

  private genId(prefix: 'p' | 'g') {
    return `${prefix}-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`;
  }
}
