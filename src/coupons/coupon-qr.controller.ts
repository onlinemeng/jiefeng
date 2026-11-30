import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { toBuffer } from 'qrcode';
import { AuthService } from '../auth/auth.service';
import { CouponsService } from './coupons.service';

/**
 * 团购券动态二维码图片接口。
 * 小程序 <image> 无法携带 Authorization 头，故用 ?token= 查询参数鉴权，
 * 校验逻辑与 AuthGuard 一致；二维码载荷本身带 HMAC 签名与时间窗，防伪造与重放。
 * 路由顺序注意：本控制器注册在 CouponsController 之前，避免 :id 通配冲突（本路由独立前缀）。
 */
@Controller('coupons')
export class CouponQrController {
  constructor(
    private readonly coupons: CouponsService,
    private readonly auth: AuthService,
  ) {}

  /** 当前时间窗的二维码 PNG（含防缓存：客户端用 t 参数强制刷新） */
  @Get(':id/qr.png')
  async qrPng(
    @Param('id') id: string,
    @Query('token') token: string | undefined,
    @Res() res: Response,
  ) {
    if (!token) throw new UnauthorizedException('未登录');
    const { uid } = this.auth.verify(token);
    const { payload } = await this.coupons.getCouponQr(uid, id);

    const png = await toBuffer(payload, {
      width: 360,
      margin: 1,
      color: { dark: '#16283F', light: '#FFFFFF' },
    });
    res.set({
      'Content-Type': 'image/png',
      // 动态码禁止缓存，窗口滚动必须重新拉取
      'Cache-Control': 'no-store',
    });
    res.send(png);
  }
}
