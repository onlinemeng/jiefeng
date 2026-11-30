ALTER TABLE `WashOrder`
  ADD COLUMN `garmentRevision` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `garmentReviewedRevision` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `expectedGarmentCount` INTEGER NULL;

ALTER TABLE `Garment`
  ADD COLUMN `requestHash` VARCHAR(64) NULL,
  ADD COLUMN `statusNote` VARCHAR(500) NULL,
  ADD COLUMN `statusUpdatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN `createdBy` VARCHAR(191) NULL,
  ADD COLUMN `updatedBy` VARCHAR(191) NULL;

CREATE TABLE `GarmentStatusLog` (
  `id` VARCHAR(191) NOT NULL,
  `garmentId` VARCHAR(191) NOT NULL,
  `fromStatus` VARCHAR(191) NOT NULL,
  `toStatus` VARCHAR(191) NOT NULL,
  `note` VARCHAR(500) NULL,
  `staffId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `GarmentStatusLog_garmentId_createdAt_idx`
  ON `GarmentStatusLog`(`garmentId`, `createdAt`);
CREATE INDEX `GarmentStatusLog_staffId_createdAt_idx`
  ON `GarmentStatusLog`(`staffId`, `createdAt`);

ALTER TABLE `GarmentStatusLog`
  ADD CONSTRAINT `GarmentStatusLog_garmentId_fkey`
  FOREIGN KEY (`garmentId`) REFERENCES `Garment`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- 历史衣物统一从版本 1 开始；状态时间优先保留最近更新时间。
UPDATE `Garment`
SET `version` = 1,
    `statusUpdatedAt` = COALESCE(`updatedAt`, `createdAt`, CURRENT_TIMESTAMP(3));

-- 旧数据没有逐次编辑版本：有档案的订单从 revision 1 开始，空订单保持 0。
UPDATE `WashOrder` o
SET o.`garmentRevision` = CASE
  WHEN EXISTS (SELECT 1 FROM `Garment` g WHERE g.`orderId` = o.`id`) THEN 1
  ELSE 0
END,
o.`garmentReviewedRevision` = 0;

-- 仅保留历史“已复核”且确有衣物的有效复核；其余订单需按当前 revision 重新复核。
UPDATE `WashOrder`
SET `garmentReviewedRevision` = `garmentRevision`
WHERE `garmentReviewStatus` = 'reviewed' AND `garmentRevision` > 0;

UPDATE `WashOrder`
SET `garmentReviewStatus` = 'pending',
    `garmentReviewedBy` = NULL,
    `garmentReviewedAt` = NULL,
    `garmentReviewedRevision` = 0
WHERE `garmentRevision` = 0 OR `garmentReviewStatus` <> 'reviewed';
