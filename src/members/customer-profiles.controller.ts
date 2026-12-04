import { Body, Controller, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { CustomerProfilesService } from './customer-profiles.service';
import { CustomerTagsService } from './customer-tags.service';
import { CreateCustomerProfileDto, UpdateCustomerProfileDto } from './customer-profile.dto';

@Controller('staff/customers')
export class CustomerProfilesController {
  constructor(private readonly profiles: CustomerProfilesService, private readonly tags: CustomerTagsService) {}

  @Get()
  search(@Query('q') q: string, @Query('tagId') tagId?: string, @Query('status') status?: string, @Query('segment') segment?: string) {
    return this.tags.searchProfiles(q, tagId, status, segment);
  }

  @Post()
  create(@Body() dto: CreateCustomerProfileDto, @Req() req: any) {
    const actor = req.staffActor || 'key';
    return this.profiles.create(dto, actor, actor === 'key' ? 'staff_web' : 'staff_miniapp');
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerProfileDto, @Req() req: any) {
    return this.profiles.update(id, dto, req.staffActor || 'key');
  }
}
