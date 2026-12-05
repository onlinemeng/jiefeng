import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health/health.controller';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { AddressesModule } from './addresses/addresses.module';
import { CouponsModule } from './coupons/coupons.module';
import { DiscountsModule } from './discounts/discounts.module';
import { ExternalCouponsModule } from './external-coupons/external-coupons.module';
import { ContentModule } from './content/content.module';
import { MembersModule } from './members/members.module';
import { GarmentsModule } from './garments/garments.module';
import { UploadsModule } from './uploads/uploads.module';
import { StaffModule } from './staff/staff.module';
import { StatsModule } from './stats/stats.module';
import { FinanceModule } from './finance/finance.module';
import { MarketingModule } from './marketing/marketing.module';
import { MemberLevelsModule } from './member-levels/member-levels.module';
import { StoreRulesModule } from './store-rules/store-rules.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    StaffModule,
    StatsModule,
    FinanceModule,
    MarketingModule,
    MemberLevelsModule,
    StoreRulesModule,
    CatalogModule,
    OrdersModule,
    AddressesModule,
    CouponsModule,
    DiscountsModule,
    ExternalCouponsModule,
    ContentModule,
    MembersModule,
    GarmentsModule,
    UploadsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
