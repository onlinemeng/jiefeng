import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { StaffService } from './staff.service';
import { StaffGuard } from './staff.guard';
import { StaffMeController } from './staff-me.controller';
import { StaffTeamController } from './staff-team.controller';
import { StaffMetaController } from './staff-meta.controller';

/**
 * 店员体系：白名单授权 + /api/staff/* 统一鉴权（双身份：门店密钥 / 店员登录态）。
 * StaffGuard 注册为全局守卫，按路径拦截，业务控制器内不再各自校验密钥。
 */
@Module({
  imports: [AuthModule],
  controllers: [StaffMeController, StaffTeamController, StaffMetaController],
  providers: [StaffService, { provide: APP_GUARD, useClass: StaffGuard }],
  exports: [StaffService],
})
export class StaffModule {}
