import { Controller, Get } from '@nestjs/common';
import { ContentService } from './content.service';

/** 首页装修内容：公开读取（小程序首页冷启动即调，不要求登录） */
@Controller('content')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get('home')
  getHome() {
    return this.content.getHome();
  }
}
