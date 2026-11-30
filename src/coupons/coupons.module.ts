import { Module } from '@nestjs/common';
import { CouponsController } from './coupons.controller';
import { CouponQrController } from './coupon-qr.controller';
import { StaffCouponsController } from './staff.controller';
import { CouponsService } from './coupons.service';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { MarketingModule } from '../marketing/marketing.module';

@Module({
  imports: [AuthModule, CatalogModule, MarketingModule],
  controllers: [CouponsController, CouponQrController, StaffCouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
