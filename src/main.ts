import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join, relative } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // 门店核销页等静态资源（public/）：/staff.html 店员手机浏览器直接打开
  const publicDir = join(__dirname, '..', 'public');
  app.useStaticAssets(publicDir, {
    // staff.html 引用的是不带 hash 的 React 入口（staff-components/xxx.js），入口再 import 带 hash 的共享 chunk。
    // 构建会删掉旧 chunk：若浏览器沿用启发式缓存里的旧入口，就会去加载已不存在的 chunk，对应页签空白。
    // 因此 HTML 与入口一律 no-cache（每次按 ETag 校验，未变则 304），只有带 hash 的 chunk 允许长期缓存。
    setHeaders: (res, filePath) => {
      const rel = relative(publicDir, filePath).replace(/\\/g, '/');
      if (rel === 'staff.html') res.setHeader('Cache-Control', 'no-cache');
      else if (rel.startsWith('staff-components/')) {
        const hashed = /-[A-Za-z0-9_-]{8}\.m?js$/.test(rel);
        res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      }
    },
  });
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
