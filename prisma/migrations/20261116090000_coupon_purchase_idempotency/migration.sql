-- 团购购买幂等与支付渠道留痕；历史记录保留 NULL，不受唯一约束影响。
ALTER TABLE `CouponAsset`
  ADD COLUMN `clientRequestId` VARCHAR(191) NULL,
  ADD COLUMN `payChannel` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `CouponAsset_userId_clientRequestId_key`
  ON `CouponAsset`(`userId`, `clientRequestId`);
