import { Module, forwardRef } from '@nestjs/common';
import { MarketingService } from './marketing.service';
import { MarketingController } from './marketing.controller';
import { StoredController } from './stored.controller';
import { PointsController } from './points.controller';
import { MemberAccountController, StaffMemberAccountController } from './member-account.controller';
import { MemberAccountService } from './member-account.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from '../auth/auth.module';
import { MemberLevelsModule } from '../member-levels/member-levels.module';
import { StoreRulesModule } from '../store-rules/store-rules.module';

@Module({
  imports: [AuthModule, forwardRef(() => MemberLevelsModule), StoreRulesModule],
  controllers: [MarketingController, StoredController, PointsController, MemberAccountController, StaffMemberAccountController],
  providers: [MarketingService, MemberAccountService, PrismaService],
  exports: [MarketingService, MemberAccountService],
})
export class MarketingModule {}
