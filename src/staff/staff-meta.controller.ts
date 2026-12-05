import { Controller, Get, Req } from '@nestjs/common';
import { createHash } from 'crypto';
import { StaffService } from './staff.service';
import { GARMENT_CATEGORIES, GARMENT_FLOW_ENABLED, ORDER_STATUS_TABS, ORDER_STATUS_TEXT, ORDER_TYPES } from '../orders/order-meta';

export interface StaffMeta {
  version: string;
  orderStatusTabs: typeof ORDER_STATUS_TABS;
  orderTypes: typeof ORDER_TYPES;
  statusText: Record<string, string>;
  garmentCategories: typeof GARMENT_CATEGORIES;
  garmentFlow: boolean;
}

let cached: StaffMeta | null = null;

/** 字典内容不变时 version 不变；小程序据此跳过重复 setData。 */
export function getStaffMeta(): StaffMeta {
  if (cached) return cached;
  const body = {
    orderStatusTabs: ORDER_STATUS_TABS,
    orderTypes: ORDER_TYPES,
    statusText: ORDER_STATUS_TEXT,
    garmentCategories: GARMENT_CATEGORIES,
    garmentFlow: GARMENT_FLOW_ENABLED,
  };
  const version = createHash('sha1').update(JSON.stringify(body)).digest('hex').slice(0, 12);
  cached = { version, ...body };
  return cached;
}

/**
 * 门店端字典接口。供小程序店员工作台运行时拉取；Web 的 React 组件在构建时直接 import 同一常量。
 * 由全局 StaffGuard 鉴权（门店密钥或在职店员）。
 */
@Controller('staff/meta')
export class StaffMetaController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  async meta(@Req() req: any) {
    const members = (await this.staff.list()).filter(member => member.status === 'active').map(member => ({ id: member.id, name: member.name }));
    return { ...getStaffMeta(), staffMembers: members };
  }
}
