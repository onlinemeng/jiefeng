import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service';
import { StaffService } from './staff.service';

/**
 * 门店端全局守卫：统一接管 /api/staff/* 鉴权（注册为 APP_GUARD）。
 * 两种身份均可通行：
 *  1. x-staff-key === STAFF_KEY（Web 工作台，店长持有）；
 *  2. 店员白名单用户的微信登录态 Bearer token（小程序店员工作台）。
 * 例外：/api/staff/team（店员名单管理）仅接受门店密钥，防止店员越权授权。
 */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    private readonly staff: StaffService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    // Express 路由默认大小写不敏感；鉴权判断也必须规范化，否则 /api/STAFF/* 可绕过守卫。
    const path: string = String(req.path || '').toLowerCase();
    const isStaffPath = path === '/api/staff' || path.startsWith('/api/staff/');
    if (!isStaffPath) return true;

    const expected = this.config.get('STAFF_KEY') || 'dev-staff-key';
    const keyOk = req.headers['x-staff-key'] === expected;
    const resolveKeyActor = async () => {
      const encodedActor = String(req.headers['x-staff-actor'] || '').trim();
      let requested = '';
      try { requested = encodedActor ? Buffer.from(encodedActor, 'base64').toString('utf8').trim() : ''; } catch { throw new ForbiddenException('当班人信息无效，请重新选择'); }
      if (!requested || requested === '店长') { req.staffActor = 'key'; return; }
      const members = await this.staff.list();
      const member = members.find((item: any) => item.status === 'active' && item.name === requested);
      if (!member) throw new ForbiddenException('当前当班人已停用或不存在，请重新选择');
      req.staffActor = member.name;
    };

    if (path.startsWith('/api/staff/team')) {
      if (keyOk) return true;
      throw new ForbiddenException('店员管理需要门店密钥');
    }
    if (path.startsWith('/api/staff/finance')) {
      if (keyOk) {
        await resolveKeyActor();
        return true;
      }
      throw new ForbiddenException('财务板块仅限门店工作台密钥访问');
    }
    if (keyOk) {
      await resolveKeyActor();
      return true;
    }

    const header: string = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    /**
     * /staff/me 是小程序「我的」页的身份探测接口。
     * 普通顾客不是店员属于正常业务结果，不能用 403 表达；否则微信控制台会出现误报。
     * 这里只放行身份探测并标记 isStaff，其他 /api/staff/* 仍严格要求店员身份。
     */
    if (path === '/api/staff/me') {
      if (token) {
        try {
          const { uid } = this.auth.verify(token);
          req.uid = uid;
          if (await this.staff.findActive(uid)) {
            req.isStaff = true;
            req.staffActor = uid;
          }
        } catch (e) {
          // 无效/过期登录态同样只返回 isStaff=false，不泄露鉴权细节。
        }
      }
      return true;
    }

    if (token) {
      const { uid } = this.auth.verify(token);
      if (await this.staff.findActive(uid)) {
        req.uid = uid;
        req.staffActor = uid;
        return true;
      }
    }
    throw new ForbiddenException('门店密钥无效或非店员账号');
  }
}
