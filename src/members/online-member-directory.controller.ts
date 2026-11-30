import { Controller, Get, Param, Query } from '@nestjs/common';
import { OnlineMemberDirectoryService } from './online-member-directory.service';

@Controller('staff/online-members')
export class OnlineMemberDirectoryController {
  constructor(private readonly members: OnlineMemberDirectoryService) {}

  @Get()
  list(@Query() query: any) { return this.members.list(query); }

  @Get(':userId')
  detail(@Param('userId') userId: string) { return this.members.detail(userId); }
}
