ALTER TABLE `WashOrder`
  ADD COLUMN `garmentReviewStatus` VARCHAR(191) NOT NULL DEFAULT 'pending',
  ADD COLUMN `garmentReviewedBy` VARCHAR(191) NULL,
  ADD COLUMN `garmentReviewedAt` DATETIME(3) NULL,
  ADD COLUMN `garmentSequence` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `Garment`
  ADD COLUMN `requestKey` VARCHAR(191) NULL,
  ADD UNIQUE INDEX `Garment_requestKey_key` (`requestKey`),
  ADD COLUMN `photoAudit` JSON NULL,
  ADD COLUMN `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

CREATE INDEX `Garment_orderId_createdAt_idx` ON `Garment`(`orderId`, `createdAt`);

UPDATE `WashOrder` o
SET o.`garmentSequence` = (
  SELECT COUNT(*) FROM `Garment` g WHERE g.`orderId` = o.`id`
);

UPDATE `Garment` g
SET g.`requestKey` = CONCAT('legacy-', g.`id`)
WHERE g.`requestKey` IS NULL;
