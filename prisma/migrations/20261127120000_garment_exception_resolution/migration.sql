-- Additional operational metadata for garment exception handling.
-- Incremental only; verify target schema and _prisma_migrations before applying.
ALTER TABLE `Garment`
  ADD COLUMN `exceptionOwner` VARCHAR(191) NULL,
  ADD COLUMN `exceptionStage` VARCHAR(32) NOT NULL DEFAULT 'awaiting_review',
  ADD COLUMN `exceptionResult` VARCHAR(500) NULL,
  ADD COLUMN `exceptionResolvedAt` DATETIME(3) NULL;

CREATE TABLE `GarmentExceptionLog` (
  `id` VARCHAR(191) NOT NULL,
  `garmentId` VARCHAR(191) NOT NULL,
  `actor` VARCHAR(191) NOT NULL,
  `owner` VARCHAR(191) NOT NULL,
  `stage` VARCHAR(32) NOT NULL,
  `result` VARCHAR(500) NOT NULL,
  `resolvedAt` DATETIME(3) NULL,
  `version` INTEGER NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `GarmentExceptionLog_garmentId_createdAt_idx` (`garmentId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `GarmentExceptionLog_garmentId_fkey` FOREIGN KEY (`garmentId`) REFERENCES `Garment` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
