-- Optional structured address book for independent offline customer profiles.
-- Incremental only; verify target schema and _prisma_migrations before applying.
CREATE TABLE `CustomerProfileAddress` (
  `id` VARCHAR(191) NOT NULL,
  `customerProfileId` VARCHAR(191) NOT NULL,
  `contact` VARCHAR(100) NOT NULL,
  `phone` VARCHAR(20) NOT NULL,
  `region` VARCHAR(100) NOT NULL,
  `detail` VARCHAR(200) NOT NULL,
  `isDefault` BOOLEAN NOT NULL DEFAULT false,
  `createdBy` VARCHAR(191) NULL,
  `updatedBy` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `CustomerProfileAddress_customerProfileId_isDefault_createdAt_idx` (`customerProfileId`, `isDefault`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `CustomerProfileAddress_customerProfileId_fkey` FOREIGN KEY (`customerProfileId`) REFERENCES `CustomerProfile` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
