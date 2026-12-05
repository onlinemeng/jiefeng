import { Module } from '@nestjs/common';
import { DiscountsController } from './discounts.controller';
import { StaffDiscountsController } from './staff-discounts.controller';
import { DiscountsService } from './discounts.service';
import { AuthModule } from '../auth/auth.module';
import { StoreRulesModule } from '../store-rules/store-rules.module';

@Module({
  imports: [AuthModule, StoreRulesModule],
  controllers: [DiscountsController, StaffDiscountsController],
  providers: [DiscountsService],
  exports: [DiscountsService],
})
export class DiscountsModule {}
