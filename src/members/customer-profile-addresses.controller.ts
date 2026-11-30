import { Body, Controller, Delete, Get, Param, Post, Put, Req } from '@nestjs/common';
import { CustomerProfileAddressDto } from './customer-profile-address.dto';
import { CustomerProfileAddressesService } from './customer-profile-addresses.service';

@Controller('staff/customers/:profileId/addresses')
export class CustomerProfileAddressesController {
  constructor(private readonly addresses: CustomerProfileAddressesService) {}

  @Get()
  list(@Param('profileId') profileId: string) { return this.addresses.list(profileId); }

  @Post()
  create(@Param('profileId') profileId: string, @Body() dto: CustomerProfileAddressDto, @Req() req: any) {
    return this.addresses.create(profileId, dto, req.staffActor || 'key');
  }

  @Put(':addressId')
  update(@Param('profileId') profileId: string, @Param('addressId') addressId: string, @Body() dto: CustomerProfileAddressDto, @Req() req: any) {
    return this.addresses.update(profileId, addressId, dto, req.staffActor || 'key');
  }

  @Post(':addressId/default')
  setDefault(@Param('profileId') profileId: string, @Param('addressId') addressId: string, @Req() req: any) {
    return this.addresses.setDefault(profileId, addressId, req.staffActor || 'key');
  }

  @Delete(':addressId')
  remove(@Param('profileId') profileId: string, @Param('addressId') addressId: string, @Req() req: any) {
    return this.addresses.remove(profileId, addressId, req.staffActor || 'key');
  }
}
