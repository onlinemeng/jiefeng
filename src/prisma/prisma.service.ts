import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  /** 是否配置了数据库（未配置时仅允许开发环境以内存模式运行） */
  readonly enabled: boolean;

  constructor(config: ConfigService) {
    super();
    this.enabled = !!config.get('DATABASE_URL');
  }

  async onModuleInit() {
    if (!this.enabled) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('生产环境必须配置 DATABASE_URL');
      }
      this.logger.warn('未配置 DATABASE_URL，数据库功能不可用（开发内存模式）');
      return;
    }
    await this.$connect();
  }

  async onModuleDestroy() {
    if (this.enabled) await this.$disconnect();
  }
}
