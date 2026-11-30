import { Module } from '@nestjs/common';
import { ContentController } from './content.controller';
import { StaffContentController } from './staff-content.controller';
import { ContentService } from './content.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule], // 复用其导出的 PrismaService
  controllers: [ContentController, StaffContentController],
  providers: [ContentService],
})
export class ContentModule {}
