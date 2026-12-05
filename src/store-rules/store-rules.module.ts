import { Module } from '@nestjs/common';
import { StoreRulesService } from './store-rules.service';
import { AuthModule } from '../auth/auth.module';

@Module({ imports: [AuthModule], providers: [StoreRulesService], exports: [StoreRulesService] })
export class StoreRulesModule {}
