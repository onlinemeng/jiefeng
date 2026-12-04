import { Module } from '@nestjs/common';
import { StaffExternalCouponsController } from './staff-external-coupons.controller';
import { ExternalCouponsService } from './external-coupons.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule], // 复用其导出的 PrismaService
  controllers: [StaffExternalCouponsController],
  providers: [ExternalCouponsService],
  exports: [ExternalCouponsService],
})
export class ExternalCouponsModule {}
