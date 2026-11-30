import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { CustomerTagsService } from './customer-tags.service';

@Controller('staff/customer-tags')
export class CustomerTagsController {
  constructor(private readonly tags: CustomerTagsService) {}

  @Get()
  list(@Query('includeDisabled') includeDisabled?: string) { return this.tags.list(includeDisabled === 'true'); }

  @Post('groups')
  createGroup(@Body() body: any) { return this.tags.createGroup(body.name, Number.isInteger(body.sortOrder) ? body.sortOrder : 0); }

  @Patch('groups/:id')
  updateGroup(@Param('id') id: string, @Body() body: any) { return this.tags.updateGroup(id, body); }

  @Post('groups/:groupId/tags')
  createTag(@Param('groupId') groupId: string, @Body() body: any) { return this.tags.createTag(groupId, body); }

  @Patch(':id')
  updateTag(@Param('id') id: string, @Body() body: any) { return this.tags.updateTag(id, body); }

  @Put('profiles/:profileId')
  setProfileTags(@Param('profileId') profileId: string, @Body() body: any, @Req() req: any) {
    return this.tags.setProfileTags(profileId, body.tagIds, req.staffActor || 'key');
  }
}
