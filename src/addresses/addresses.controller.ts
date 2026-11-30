import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { AddressesService } from './addresses.service';
import { AddressDto } from './address.dto';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

/** 收货/取衣地址：全部接口需要登录，且只能操作本人地址 */
@Controller('addresses')
@UseGuards(AuthGuard)
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  list(@CurrentUser() uid: string) {
    return this.addresses.list(uid);
  }

  @Post()
  create(@CurrentUser() uid: string, @Body() dto: AddressDto) {
    return this.addresses.create(uid, dto);
  }

  @Put(':id')
  update(@CurrentUser() uid: string, @Param('id') id: string, @Body() dto: AddressDto) {
    return this.addresses.update(uid, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() uid: string, @Param('id') id: string) {
    return this.addresses.remove(uid, id);
  }
}
