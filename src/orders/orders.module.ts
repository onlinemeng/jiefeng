import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { StaffOrdersController } from './staff-orders.controller';
import { OrdersService } from './orders.service';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AddressesModule } from '../addresses/addresses.module';
import { DiscountsModule } from '../discounts/discounts.module';
import { MembersModule } from '../members/members.module';
import { MarketingModule } from '../marketing/marketing.module';
import { StoreRulesModule } from '../store-rules/store-rules.module';

@Module({
  imports: [AuthModule, CatalogModule, AddressesModule, DiscountsModule, MembersModule, MarketingModule, StoreRulesModule],
  controllers: [OrdersController, StaffOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
