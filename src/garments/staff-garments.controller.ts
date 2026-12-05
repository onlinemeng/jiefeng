import {
  Body,
  Controller,
  Req,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { GarmentsService } from './garments.service';
import { CreateGarmentsDto } from './create-garments.dto';
import { AdvanceGarmentDto } from './advance-garment.dto';
import { UpdateGarmentDto } from './garment-photo.dto';
import { ReviewGarmentsDto } from './review-garments.dto';
import { GarmentNoteDto } from './garment-note.dto';

/**
 * 门店衣物追踪操作台。
 * 鉴权由全局 StaffGuard 统一接管（门店密钥或店员登录态）。
 */
@Controller('staff')
export class StaffGarmentsController {
  constructor(private readonly garments: GarmentsService) {}

  @Post('garments/labels/printed')
  markLabelsPrinted(@Body('ids') ids: string[], @Req() req: any) { return this.garments.markLabelsPrinted(ids, req.staffActor || 'key'); }

  /** 为一笔订单批量建档衣物（收衣后） */
  @Post('orders/:orderId/garments')
  create(@Param('orderId') orderId: string, @Body() dto: CreateGarmentsDto, @Req() req: any) {
    return this.garments.createForOrder(orderId, dto, req.staffActor || 'key');
  }

  /** 衣物工作区聚合：清单、件数、状态汇总、revision 与有效复核状态。 */
  @Get('orders/:orderId/garment-workspace')
  workspace(@Param('orderId') orderId: string) {
    return this.garments.getWorkspace(orderId);
  }

  /** 某订单的衣物清单 */
  @Get('orders/:orderId/garments')
  listByOrder(@Param('orderId') orderId: string) {
    return this.garments.listStaffByOrder(orderId);
  }

  /** 查询整单建档复核状态 */
  @Get('orders/:orderId/garments/review')
  reviewState(@Param('orderId') orderId: string) {
    return this.garments.getReviewState(orderId);
  }

  /** 整单衣物建档复核：复核状态独立于洗护状态 */
  @Post('orders/:orderId/garments/review')
  review(@Param('orderId') orderId: string, @Body() dto: ReviewGarmentsDto, @Req() req: any) {
    return this.garments.reviewOrder(orderId, req.staffActor || 'key', dto.revision);
  }

  /** 已建档衣物补拍并可更新品类/描述，保留原照片并记录操作审计 */
  @Post('garments/:id/photos')
  addPhotos(@Param('id') id: string, @Body() dto: UpdateGarmentDto, @Req() req: any) {
    return this.garments.updateGarment(id, dto, req.staffActor || 'key');
  }

  /** 门店内部备注（仅后台可见）；不改档案版本，不受订单状态限制 */
  @Post('garments/:id/note')
  saveNote(@Param('id') id: string, @Body() dto: GarmentNoteDto, @Req() req: any) {
    return this.garments.saveInternalNote(id, dto.note, req.staffActor || 'key');
  }

  @Get('garment-work-queue')
  workQueue(@Query() query: any) { return this.garments.listOperationalQueue(query); }

  @Post('garments/:id/exception-resolution')
  resolveException(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.garments.resolveException(id, body, req.staffActor || 'key');
  }

  @Get('garments/:id/exception-history')
  exceptionHistory(@Param('id') id: string) {
    return this.garments.getExceptionHistory(id);
  }

  /** 按衣物码查询（扫码枪录入） */
  @Get('garments/:garmentNo')
  findByNo(@Param('garmentNo') garmentNo: string) {
    return this.garments.findByNo(garmentNo);
  }

  /** 推进衣物状态 */
  @Post('garments/:id/status')
  advance(@Param('id') id: string, @Body() dto: AdvanceGarmentDto, @Req() req: any) {
    return this.garments.advance(id, dto.status, dto.expectedVersion, dto.note, req.staffActor || 'key');
  }
}
