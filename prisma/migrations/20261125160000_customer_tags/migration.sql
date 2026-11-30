-- Customer audience tags are independent of membership level and identity-linking.
-- Apply only after verifying target schema and migration baseline.
CREATE TABLE `CustomerTagGroup` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `status` VARCHAR(191) NOT NULL DEFAULT 'active',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `CustomerTagGroup_name_key` (`name`),
  INDEX `CustomerTagGroup_status_sortOrder_idx` (`status`, `sortOrder`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CustomerTag` (
  `id` VARCHAR(191) NOT NULL,
  `groupId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `color` VARCHAR(191) NOT NULL DEFAULT '#537A68',
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `status` VARCHAR(191) NOT NULL DEFAULT 'active',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `CustomerTag_groupId_name_key` (`groupId`, `name`),
  INDEX `CustomerTag_groupId_status_sortOrder_idx` (`groupId`, `status`, `sortOrder`),
  CONSTRAINT `CustomerTag_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `CustomerTagGroup` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CustomerTagAssignment` (
  `id` VARCHAR(191) NOT NULL,
  `tagId` VARCHAR(191) NOT NULL,
  `customerProfileId` VARCHAR(191) NULL,
  `userId` VARCHAR(191) NULL,
  `assignedBy` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `CustomerTagAssignment_tagId_customerProfileId_key` (`tagId`, `customerProfileId`),
  UNIQUE INDEX `CustomerTagAssignment_tagId_userId_key` (`tagId`, `userId`),
  INDEX `CustomerTagAssignment_customerProfileId_tagId_idx` (`customerProfileId`, `tagId`),
  INDEX `CustomerTagAssignment_userId_tagId_idx` (`userId`, `tagId`),
  CONSTRAINT `CustomerTagAssignment_tagId_fkey` FOREIGN KEY (`tagId`) REFERENCES `CustomerTag` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `CustomerTagAssignment_customerProfileId_fkey` FOREIGN KEY (`customerProfileId`) REFERENCES `CustomerProfile` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `CustomerTagAssignment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
