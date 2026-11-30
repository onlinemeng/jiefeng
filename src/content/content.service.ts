import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { HomeContentDto } from './home-content.dto';

/** 内置默认首页内容：数据库无发布记录/内存模式启动时的兜底 */
export const DEFAULT_HOME = {
  brand: { name: '洁丰洗衣', store: '望京店', openHours: '9:00-21:00', isOpen: true, avatar: '' },
  banners: [
    { id: 1, title: '换季洗护季', subtitle: '羽绒服/大衣清洗套餐 限时特惠', image: '' },
    { id: 2, title: '新人专享礼', subtitle: '注册即领洗护优惠券', image: '' },
    { id: 3, title: '免费取送', subtitle: '会员权益 · 覆盖范围内上门取送', image: '' },
  ],
  notices: [{ id: 1, text: '春节营业时间调整：2月9日至2月13日休息' }],
  categories: [
    { name: '干洗', icon: '🧥' },
    { name: '水洗', icon: '👕' },
    { name: '熨烫', icon: '🧺' },
    { name: '更多', icon: '➕' },
  ],
  store: { address: '朝阳区望京街道xx路12号', phone: '010-xxxx xxxx' },
  pages: {
    serviceAgreement: {
      title: '服务协议',
      content:
        '欢迎使用洁丰洗衣服务。请您在使用本小程序前仔细阅读本协议。\n\n' +
        '一、服务内容\n洁丰洗衣为用户提供衣物干洗、水洗、熨烫、皮具护理等洗护服务及上门取送服务。\n\n' +
        '二、服务流程\n1. 用户在线下单并支付；2. 门店确认订单后安排取件/到店；3. 完成洗护后通知用户取衣或送回。\n\n' +
        '三、赔偿责任\n因门店操作原因造成衣物损坏或丢失的，门店将按行业惯例及洗护费用倍数进行协商赔偿。请用户下单时如实申报衣物价值。\n\n' +
        '四、用户义务\n请确保送洗衣物内无现金、证件等贵重物品遗留；特殊面料、附件请在备注中说明。\n\n' +
        '五、协议变更\n门店有权根据法律法规及经营情况调整本协议，调整后将通过小程序公告告知。',
    },
    privacyPolicy: {
      title: '隐私政策',
      content:
        '洁丰洗衣（以下简称"我们"）重视您的个人信息保护。\n\n' +
        '一、信息收集\n1. 登录信息：微信授权头像、昵称；2. 订单信息：姓名、手机号、地址、衣物描述；3. 支付信息：订单金额与支付状态（不存储银行卡号）。\n\n' +
        '二、信息使用\n您的信息仅用于订单履约、售后服务、会员权益发放与经营统计分析。\n\n' +
        '三、信息保护\n我们采用加密传输与访问控制保护您的信息，未经授权不向第三方提供，法律法规另有规定的除外。\n\n' +
        '四、您的权利\n您可以在"我的-个人资料"中查看、修改个人信息；如需注销账户请联系门店客服。\n\n' +
        '五、未成年人保护\n我们不面向未满 14 周岁的未成年人提供服务，请您在监护人指导下使用。',
    },
    about: {
      title: '关于我们',
      content:
        '洁丰洗衣，您身边的品质洗护专家。\n\n' +
        '【品牌简介】\n洁丰洗衣专注衣物洗护多年，提供干洗、水洗、熨烫、皮具护理、家居清洗一站式服务。\n\n' +
        '【服务承诺】\n· 专业设备与环保洗涤剂\n· 洗护不满意免费重洗\n· 覆盖范围免费上门取送\n\n' +
        '【联系我们】\n门店地址：朝阳区望京街道xx路12号\n营业时间：9:00-21:00\n客服电话：010-xxxx xxxx\n\n' +
        '【版本信息】\n洁丰洗衣小程序 v1.0.0',
    },
  },
};

/**
 * 首页装修内容（ContentRelease 发布模型）。
 * 读：最新一条 published；写：staff 发布，版本号递增，历史版本留档可回滚（回滚=旧版本重新发布）。
 */
@Injectable()
export class ContentService {
  /** 内存模式当前发布（仅未配置 DATABASE_URL 时） */
  private mem: { version: number; payload: any; publishedAt: string } = {
    version: 1,
    payload: DEFAULT_HOME,
    publishedAt: new Date().toISOString(),
  };

  constructor(private readonly prisma: PrismaService) {}

  /** 当前已发布的首页内容（无发布记录时返回内置默认） */
  async getHome() {
    if (this.prisma.enabled) {
      const row = await this.prisma.contentRelease.findFirst({
        where: { status: 'published' },
        orderBy: { version: 'desc' },
      });
      if (!row) {
        return { version: 0, payload: DEFAULT_HOME, publishedAt: null };
      }
      return {
        version: row.version,
        payload: row.payloadJson,
        publishedAt: row.publishedAt?.toISOString() ?? null,
      };
    }
    return { version: this.mem.version, payload: this.mem.payload, publishedAt: this.mem.publishedAt };
  }

  /** 发布新版本：分区增量合并到当前内容之上，版本号 +1，旧版本归档 */
  async publish(dto: HomeContentDto, staffName?: string) {
    const current = await this.getHome();
    const payload = { ...(current.payload as object), ...(dto as object) };
    const version = current.version + 1;
    const now = new Date();

    if (this.prisma.enabled) {
      const row = await this.prisma.$transaction(async (tx) => {
        await tx.contentRelease.updateMany({
          where: { status: 'published' },
          data: { status: 'archived' },
        });
        return tx.contentRelease.create({
          data: {
            version,
            status: 'published',
            payloadJson: payload,
            createdBy: staffName ?? null,
            publishedAt: now,
          },
        });
      });
      return { version: row.version, payload: row.payloadJson, publishedAt: row.publishedAt };
    }

    this.mem = { version, payload, publishedAt: now.toISOString() };
    return { version, payload, publishedAt: this.mem.publishedAt };
  }
}
