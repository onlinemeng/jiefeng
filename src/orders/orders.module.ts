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

@Module({
  imports: [AuthModule, CatalogModule, AddressesModule, DiscountsModule, MembersModule, MarketingModule],
  controllers: [OrdersController, StaffOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
