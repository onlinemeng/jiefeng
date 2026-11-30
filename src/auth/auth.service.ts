import { Injectable, UnauthorizedException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { signToken, verifyToken } from './token.util';

@Injectable()
export class AuthService {
  /** 开发内存模式用户表（仅未配置 DATABASE_URL 时使用） */
  private readonly memUsers = new Map<string, any>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * 微信登录：小程序 wx.login() 的 code 换 openid，签发登录态。
   * openid 只由服务端通过 code2session 取得，绝不信任客户端传入。
   * 开发 mock 模式：未配置 AppSecret 且非生产环境时，code "mock" 返回测试用户。
   */
  async login(code: string) {
    if (!code || typeof code !== 'string' || code.length > 128) {
      throw new UnauthorizedException('无效的登录凭证');
    }
    const openid = await this.code2session(code);
    const user = this.prisma.enabled
      ? await this.prisma.user.upsert({
          where: { openid },
          create: { openid },
          update: {},
        })
      : this.memUpsert(openid);
    const token = signToken({ uid: user.id }, this.config.get('AUTH_TOKEN_SECRET') || 'dev-only-secret');
    return { token, user: this.toSafeUser(user) };
  }

  private async code2session(code: string): Promise<string> {
    const appid = this.config.get('WECHAT_APPID');
    const secret = this.config.get('WECHAT_APPSECRET');
    const isProd = this.config.get('NODE_ENV') === 'production';

    if (!secret) {
      if (isProd) throw new ServiceUnavailableException('服务端未配置 WECHAT_APPSECRET');
      if (code === 'mock') return 'mock-openid-001';
      // 开发环境未配置密钥时，任何 code 都映射为独立测试用户，避免串号
      return `dev-${code.slice(0, 24)}`;
    }

    const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
    const res = await fetch(url);
    const data = (await res.json()) as { openid?: string; errcode?: number; errmsg?: string };
    if (!data.openid) {
      throw new UnauthorizedException(`微信登录失败（${data.errcode ?? 'network'}）`);
    }
    return data.openid;
  }

  verify(token: string): { uid: string } {
    const payload = verifyToken(token, this.config.get('AUTH_TOKEN_SECRET') || 'dev-only-secret');
    if (!payload?.uid) throw new UnauthorizedException('登录态无效或已过期');
    return { uid: payload.uid };
  }

  async getUser(uid: string) {
    const user = this.prisma.enabled
      ? await this.prisma.user.findUnique({ where: { id: uid } })
      : [...this.memUsers.values()].find((u) => u.id === uid) ?? null;
    if (!user) throw new UnauthorizedException('用户不存在');
    return this.toSafeUser(user);
  }

  /** 用户简要信息（门店端展示下单用户用；不含 openid） */
  async findBrief(uid: string) {
    const u = this.prisma.enabled
      ? await this.prisma.user.findUnique({ where: { id: uid }, select: { id: true, nickname: true, phone: true } })
      : [...this.memUsers.values()].find((x) => x.id === uid) ?? null;
    return u ? { id: u.id, nickname: u.nickname ?? null, phone: u.phone ?? null } : null;
  }

  /** 内存模式 upsert：字段与 Prisma User 模型保持一致 */
  private memUpsert(openid: string) {
    let user = this.memUsers.get(openid);
    if (!user) {
      user = {
        id: `mem-${this.memUsers.size + 1}`,
        openid,
        nickname: null,
        avatarUrl: null,
        memberLevel: 'NORMAL',
        freePickupUntil: null,
      };
      this.memUsers.set(openid, user);
    }
    return user;
  }

  /** 对外用户对象：不含 openid（openid 不下发前端） */
  private toSafeUser(user: any) {
    return {
      id: user.id,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      memberLevel: user.memberLevel,
      freePickupUntil: user.freePickupUntil,
    };
  }
}
