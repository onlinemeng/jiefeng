import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerProfileAddressDto } from './customer-profile-address.dto';
import { CustomerProfilesService } from './customer-profiles.service';

@Injectable()
export class CustomerProfileAddressesService {
  private readonly mem = new Map<string, any>();
  private seq = 0;

  constructor(private readonly prisma: PrismaService, private readonly profiles: CustomerProfilesService) {}

  private normalize(input: CustomerProfileAddressDto) {
    const result = {
      contact: String(input.contact || '').trim(),
      phone: String(input.phone || '').replace(/[\s-]/g, ''),
      region: String(input.region || '').trim(),
      detail: String(input.detail || '').trim(),
    };
    if (!result.contact || result.contact.length > 100) throw new BadRequestException('联系人必填且不超过100字');
    if (!/^1\d{10}$/.test(result.phone)) throw new BadRequestException('请输入有效的 11 位手机号');
    if (!result.region || result.region.length > 100) throw new BadRequestException('所在地区必填且不超过100字');
    if (!result.detail || result.detail.length > 200) throw new BadRequestException('详细地址必填且不超过200字');
    return result;
  }

  private async assertProfile(profileId: string, write = false, tx: any = this.prisma) {
    const profile = this.prisma.enabled
      ? await tx.customerProfile.findUnique({ where: { id: profileId }, select: { id: true, status: true } })
      : await this.profiles.findById(profileId);
    if (!profile || profile.status === 'merged') throw new NotFoundException('顾客档案不存在');
    if (write && profile.status !== 'active') throw new BadRequestException('顾客档案已停用，不能修改地址');
    return profile;
  }

  async list(profileId: string) {
    await this.assertProfile(profileId);
    if (this.prisma.enabled) return this.prisma.customerProfileAddress.findMany({ where: { customerProfileId: profileId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }] });
    return [...this.mem.values()].filter(row => row.customerProfileId === profileId).sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || String(a.createdAt).localeCompare(String(b.createdAt)));
  }

  async create(profileId: string, input: CustomerProfileAddressDto, actor: string) {
    const address = this.normalize(input);
    if (this.prisma.enabled) {
      return this.prisma.$transaction(async (tx: any) => {
        await tx.$queryRaw`SELECT id FROM CustomerProfile WHERE id = ${profileId} FOR UPDATE`;
        const profile = await this.assertProfile(profileId, true, tx);
        const count = await tx.customerProfileAddress.count({ where: { customerProfileId: profileId } });
        const isDefault = Boolean(input.isDefault) || count === 0;
        const now = new Date();
        if (isDefault) await tx.customerProfileAddress.updateMany({ where: { customerProfileId: profileId, isDefault: true }, data: { isDefault: false, updatedBy: actor, updatedAt: now } });
        return tx.customerProfileAddress.create({ data: { ...address, customerProfileId: profile.id, isDefault, createdBy: actor, updatedBy: actor, createdAt: now, updatedAt: now } });
      });
    }
    await this.assertProfile(profileId, true);
    const rows = [...this.mem.values()].filter(row => row.customerProfileId === profileId);
    const isDefault = Boolean(input.isDefault) || rows.length === 0;
    const now = new Date().toISOString();
    if (isDefault) rows.filter(row => row.isDefault).forEach(row => Object.assign(row, { isDefault: false, updatedBy: actor, updatedAt: now }));
    const row = { id: `cpa-${++this.seq}-${randomBytes(3).toString('hex')}`, ...address, customerProfileId: profileId, isDefault, createdBy: actor, updatedBy: actor, createdAt: now, updatedAt: now };
    this.mem.set(row.id, row);
    return row;
  }

  async update(profileId: string, id: string, input: CustomerProfileAddressDto, actor: string) {
    const address = this.normalize(input);
    if (this.prisma.enabled) return this.prisma.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT id FROM CustomerProfile WHERE id = ${profileId} FOR UPDATE`;
      await this.assertProfile(profileId, true, tx);
      const current = await tx.customerProfileAddress.findFirst({ where: { id, customerProfileId: profileId } });
      if (!current) throw new NotFoundException('地址不存在');
      const isDefault = input.isDefault === true || (input.isDefault === undefined && current.isDefault) || (input.isDefault === false && current.isDefault);
      const now = new Date();
      if (isDefault) await tx.customerProfileAddress.updateMany({ where: { customerProfileId: profileId, id: { not: id }, isDefault: true }, data: { isDefault: false, updatedBy: actor, updatedAt: now } });
      return tx.customerProfileAddress.update({ where: { id }, data: { ...address, isDefault, updatedBy: actor, updatedAt: now } });
    });
    await this.assertProfile(profileId, true);
    const current = this.mem.get(id);
    if (!current || current.customerProfileId !== profileId) throw new NotFoundException('地址不存在');
    const isDefault = input.isDefault === true || (input.isDefault === undefined && current.isDefault) || (input.isDefault === false && current.isDefault);
    const now = new Date().toISOString();
    if (isDefault) [...this.mem.values()].filter(row => row.customerProfileId === profileId && row.id !== id && row.isDefault).forEach(row => Object.assign(row, { isDefault: false, updatedBy: actor, updatedAt: now }));
    Object.assign(current, address, { isDefault, updatedBy: actor, updatedAt: now });
    return current;
  }

  async setDefault(profileId: string, id: string, actor: string) {
    if (this.prisma.enabled) return this.prisma.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT id FROM CustomerProfile WHERE id = ${profileId} FOR UPDATE`;
      await this.assertProfile(profileId, true, tx);
      const address = await tx.customerProfileAddress.findFirst({ where: { id, customerProfileId: profileId } });
      if (!address) throw new NotFoundException('地址不存在');
      const now = new Date();
      await tx.customerProfileAddress.updateMany({ where: { customerProfileId: profileId, id: { not: id }, isDefault: true }, data: { isDefault: false, updatedBy: actor, updatedAt: now } });
      return tx.customerProfileAddress.update({ where: { id }, data: { isDefault: true, updatedBy: actor, updatedAt: now } });
    });
    await this.assertProfile(profileId, true);
    const address = this.mem.get(id);
    if (!address || address.customerProfileId !== profileId) throw new NotFoundException('地址不存在');
    const now = new Date().toISOString();
    [...this.mem.values()].filter(row => row.customerProfileId === profileId && (row.isDefault || row.id === id)).forEach(row => Object.assign(row, { isDefault: row.id === id, updatedBy: actor, updatedAt: now }));
    return address;
  }

  async remove(profileId: string, id: string, actor = 'key') {
    if (this.prisma.enabled) return this.prisma.$transaction(async (tx: any) => {
      await tx.$queryRaw`SELECT id FROM CustomerProfile WHERE id = ${profileId} FOR UPDATE`;
      await this.assertProfile(profileId, true, tx);
      const address = await tx.customerProfileAddress.findFirst({ where: { id, customerProfileId: profileId } });
      if (!address) throw new NotFoundException('地址不存在');
      await tx.customerProfileAddress.delete({ where: { id } });
      if (address.isDefault) {
        const next = await tx.customerProfileAddress.findFirst({ where: { customerProfileId: profileId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
        if (next) await tx.customerProfileAddress.update({ where: { id: next.id }, data: { isDefault: true, updatedBy: actor, updatedAt: new Date() } });
      }
      return { deleted: true };
    });
    await this.assertProfile(profileId, true);
    const address = this.mem.get(id);
    if (!address || address.customerProfileId !== profileId) throw new NotFoundException('地址不存在');
    this.mem.delete(id);
    if (address.isDefault) {
      const next = [...this.mem.values()].filter(row => row.customerProfileId === profileId).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
      if (next) Object.assign(next, { isDefault: true, updatedBy: actor, updatedAt: new Date().toISOString() });
    }
    return { deleted: true };
  }
}
