import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MarketingModule } from '../marketing/marketing.module';
import { MemberLevelsService } from './member-levels.service';
import { MemberLevelsController } from './member-levels.controller';
import { MemberDayController } from './member-day.controller';
import { PublicMemberLevelsController } from './public-member-levels.controller';

@Module({
  imports: [AuthModule, forwardRef(() => MarketingModule)],
  controllers: [MemberLevelsController, MemberDayController, PublicMemberLevelsController],
  providers: [MemberLevelsService],
  exports: [MemberLevelsService],
})
export class MemberLevelsModule {}
