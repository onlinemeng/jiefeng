-- 修改外键列前先解除约束，随后恢复原有 RESTRICT 语义。
ALTER TABLE `WashOrder` DROP FOREIGN KEY `WashOrder_userId_fkey`;

ALTER TABLE `WashOrder`
  MODIFY COLUMN `userId` VARCHAR(191) NULL,
  ADD COLUMN `customerProfileId` VARCHAR(191) NULL,
  ADD COLUMN `source` VARCHAR(191) NOT NULL DEFAULT 'miniprogram',
  ADD COLUMN `createdBy` VARCHAR(191) NULL,
  ADD COLUMN `clientRequestId` VARCHAR(191) NULL,
  ADD COLUMN `requestHash` VARCHAR(191) NULL,
  ADD COLUMN `remark` VARCHAR(200) NULL,
  ADD UNIQUE INDEX `WashOrder_clientRequestId_key` (`clientRequestId`),
  ADD INDEX `WashOrder_customerProfileId_createdAt_idx` (`customerProfileId`, `createdAt`),
  ADD INDEX `WashOrder_source_createdAt_idx` (`source`, `createdAt`),
  ADD CONSTRAINT `WashOrder_customerProfileId_fkey` FOREIGN KEY (`customerProfileId`) REFERENCES `CustomerProfile` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `WashOrder_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `PaymentRecord`
  ADD COLUMN `staffId` VARCHAR(191) NULL,
  ADD COLUMN `note` VARCHAR(100) NULL,
  ADD COLUMN `refundedBy` VARCHAR(191) NULL,
  ADD COLUMN `refundNote` VARCHAR(100) NULL;

-- 现有 User 外键继续保留 RESTRICT，避免删除用户时解除历史订单归属。
