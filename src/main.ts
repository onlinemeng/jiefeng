import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // 门店核销页等静态资源（public/）：/staff.html 店员手机浏览器直接打开
  app.useStaticAssets(join(__dirname, '..', 'public'));
  // 收衣拍照等上传文件（uploads/）：文件名随机不可枚举，缓存 30 天
  app.useStaticAssets(join(__dirname, '..', 'uploads'), { prefix: '/uploads/', maxAge: '30d' });
  // 全局输入校验：所有写入类接口在服务端重复校验（不只信前端）
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT || 3000);
  await app.listen(port, '127.0.0.1');
  console.log(`jiefeng-server listening on 127.0.0.1:${port}`);
}
bootstrap();
