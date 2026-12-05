import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface StoreRules {
  storedTiers: { amountFen: number; bonusFen: number }[];
  welcomeCoupon: { enabled: boolean; amountFen: number; thresholdFen: number; validDays: number };
  delivery: { singleFen: number; roundTripFen: number; freeThresholdFen: number };
}

export const DEFAULT_STORE_RULES: StoreRules = {
  storedTiers: [
    { amountFen: 10000, bonusFen: 0 }, { amountFen: 20000, bonusFen: 1000 },
    { amountFen: 50000, bonusFen: 4000 }, { amountFen: 100000, bonusFen: 10000 },
  ],
  welcomeCoupon: { enabled: true, amountFen: 1000, thresholdFen: 5000, validDays: 30 },
  delivery: { singleFen: 500, roundTripFen: 500, freeThresholdFen: 0 },
};

@Injectable()
export class StoreRulesService {
  private memory: StoreRules = JSON.parse(JSON.stringify(DEFAULT_STORE_RULES));
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<StoreRules> {
    let value: any = this.memory;
    if (this.prisma.enabled) {
      const row = await this.prisma.storeConfig.findUnique({ where: { key: 'storeOperationsRules' } });
      if (row) { try { value = JSON.parse(row.value); } catch { value = DEFAULT_STORE_RULES; } }
      else value = DEFAULT_STORE_RULES;
    }
    return {
      storedTiers: Array.isArray(value.storedTiers) ? value.storedTiers : DEFAULT_STORE_RULES.storedTiers,
      welcomeCoupon: { ...DEFAULT_STORE_RULES.welcomeCoupon, ...(value.welcomeCoupon || {}) },
      delivery: { ...DEFAULT_STORE_RULES.delivery, ...(value.delivery || {}) },
    };
  }

  async set(input: any): Promise<StoreRules> {
    if (!Array.isArray(input?.storedTiers) || !input.storedTiers.length || input.storedTiers.length > 12) throw new BadRequestException('储值档位须为1至12档');
    const storedTiers = input.storedTiers.map((tier: any) => {
      const amountFen = Number(tier?.amountFen), bonusFen = Number(tier?.bonusFen);
      if (!Number.isInteger(amountFen) || amountFen < 1000 || amountFen > 500000 || !Number.isInteger(bonusFen) || bonusFen < 0 || bonusFen > amountFen) throw new BadRequestException('储值档位金额或赠送金额无效');
      return { amountFen, bonusFen };
    }).sort((a: any, b: any) => a.amountFen - b.amountFen);
    if (new Set(storedTiers.map((tier: any) => tier.amountFen)).size !== storedTiers.length) throw new BadRequestException('储值档位金额不可重复');
    const welcome = input.welcomeCoupon || {};
    const delivery = input.delivery || {};
    const validFen = (value: any, label: string, max = 1000000) => {
      const n = Number(value); if (!Number.isInteger(n) || n < 0 || n > max) throw new BadRequestException(`${label}须为有效的非负金额（分）`); return n;
    };
    const amountFen = validFen(welcome.amountFen, '新人券面额');
    const thresholdFen = validFen(welcome.thresholdFen, '新人券门槛');
    const validDays = Number(welcome.validDays);
    if (!Number.isInteger(validDays) || validDays < 1 || validDays > 365) throw new BadRequestException('新人券有效期须为1至365天');
    const result: StoreRules = {
      storedTiers,
      welcomeCoupon: { enabled: welcome.enabled === true, amountFen, thresholdFen, validDays },
      delivery: {
        singleFen: validFen(delivery.singleFen, '单程取送费'),
        roundTripFen: validFen(delivery.roundTripFen, '往返取送费'),
        freeThresholdFen: validFen(delivery.freeThresholdFen, '免配送费门槛'),
      },
    };
    if (this.prisma.enabled) await this.prisma.storeConfig.upsert({ where: { key: 'storeOperationsRules' }, update: { value: JSON.stringify(result) }, create: { key: 'storeOperationsRules', value: JSON.stringify(result) } });
    this.memory = result;
    return result;
  }
}
