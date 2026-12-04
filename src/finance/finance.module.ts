import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersModule } from '../orders/orders.module';
import { MarketingModule } from '../marketing/marketing.module';
import { CouponsModule } from '../coupons/coupons.module';
import { ExternalCouponsModule } from '../external-coupons/external-coupons.module';

@Module({
  imports: [OrdersModule, MarketingModule, CouponsModule, ExternalCouponsModule],
  controllers: [FinanceController],
  providers: [FinanceService, PrismaService],
  exports: [FinanceService],
})
export class FinanceModule {}
