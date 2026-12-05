import { Module } from '@nestjs/common';
import { MembersController } from './members.controller';
import { StaffMembersController } from './staff-members.controller';
import { MembersService } from './members.service';
import { CustomerProfilesController } from './customer-profiles.controller';
import { CustomerProfilesService } from './customer-profiles.service';
import { CustomerTagsController } from './customer-tags.controller';
import { CustomerTagsService } from './customer-tags.service';
import { CustomerProfileAddressesController } from './customer-profile-addresses.controller';
import { CustomerProfileAddressesService } from './customer-profile-addresses.service';
import { OnlineMemberDirectoryController } from './online-member-directory.controller';
import { OnlineMemberDirectoryService } from './online-member-directory.service';
import { MemberLevelsModule } from '../member-levels/member-levels.module';
import { AuthModule } from '../auth/auth.module';
import { StoreRulesModule } from '../store-rules/store-rules.module';

@Module({
  imports: [AuthModule, MemberLevelsModule, StoreRulesModule],
  controllers: [MembersController, StaffMembersController, CustomerProfilesController, CustomerTagsController, CustomerProfileAddressesController, OnlineMemberDirectoryController],
  providers: [MembersService, CustomerProfilesService, CustomerTagsService, CustomerProfileAddressesService, OnlineMemberDirectoryService],
  exports: [MembersService, CustomerProfilesService],
})
export class MembersModule {}
