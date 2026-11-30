import { Module } from '@nestjs/common';
import { GarmentsController } from './garments.controller';
import { StaffGarmentsController } from './staff-garments.controller';
import { GarmentsService } from './garments.service';
import { AuthModule } from '../auth/auth.module';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [AuthModule, OrdersModule],
  controllers: [GarmentsController, StaffGarmentsController],
  providers: [GarmentsService],
})
export class GarmentsModule {}
