import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import {
  CreateGroupDto,
  CreateProductDto,
  UpdateGroupDto,
  UpdateGroupStatusDto,
  UpdateProductDto,
  UpdateProductStatusDto,
} from './catalog-admin.dto';

/**
 * 门店商品管理。
 * 路由在 /api/staff/* 下，由全局 StaffGuard 统一鉴权（门店密钥或在职店员）。
 */
@Controller('staff/catalog')
export class StaffCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  listProducts() {
    return this.catalog.listAdminProducts();
  }

  @Post('products')
  createProduct(@Body() dto: CreateProductDto) {
    return this.catalog.createProduct(dto);
  }

  @Put('products/:id')
  updateProduct(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.catalog.updateProduct(id, dto);
  }

  @Patch('products/:id/status')
  setProductStatus(@Param('id') id: string, @Body() dto: UpdateProductStatusDto) {
    return this.catalog.setProductStatus(id, dto.status);
  }

  @Delete('products/:id')
  deleteProduct(@Param('id') id: string) {
    return this.catalog.deleteProduct(id);
  }

  @Get('groups')
  listGroups() {
    return this.catalog.listAdminGroups();
  }

  @Post('groups')
  createGroup(@Body() dto: CreateGroupDto) {
    return this.catalog.createGroup(dto);
  }

  @Put('groups/:id')
  updateGroup(@Param('id') id: string, @Body() dto: UpdateGroupDto) {
    return this.catalog.updateGroup(id, dto);
  }

  @Patch('groups/:id/status')
  setGroupStatus(@Param('id') id: string, @Body() dto: UpdateGroupStatusDto) {
    return this.catalog.setGroupStatus(id, dto.status);
  }

  @Delete('groups/:id')
  deleteGroup(@Param('id') id: string) {
    return this.catalog.deleteGroup(id);
  }
}
