import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service';

/** 商品/团购读取：公开接口，无需登录 */
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  listProducts(@Query('cat') cat?: string) {
    return this.catalog.listProducts(cat || undefined);
  }

  @Get('products/:id')
  getProduct(@Param('id') id: string) {
    return this.catalog.getProduct(id);
  }

  @Get('groups')
  listGroups() {
    return this.catalog.listGroups();
  }

  @Get('groups/:id')
  getGroup(@Param('id') id: string) {
    return this.catalog.getGroup(id);
  }
}
