-- Unified member accounts and immutable balance ledger.
-- Incremental only; verify target schema and _prisma_migrations before applying.
CREATE TABLE `MemberAccount` (
 `id` VARCHAR(191) NOT NULL, `status` VARCHAR(191) NOT NULL DEFAULT 'active', `currency` VARCHAR(191) NOT NULL DEFAULT 'CNY',
 `currentBalanceFen` INTEGER NOT NULL DEFAULT 0, `version` INTEGER NOT NULL DEFAULT 0,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `updatedAt` DATETIME(3) NOT NULL,
 PRIMARY KEY (`id`), INDEX `MemberAccount_status_updatedAt_idx` (`status`,`updatedAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `MemberAccountLink` (
 `id` VARCHAR(191) NOT NULL, `accountId` VARCHAR(191) NOT NULL, `identityType` VARCHAR(191) NOT NULL,
 `userId` VARCHAR(191) NULL, `customerProfileId` VARCHAR(191) NULL, `status` VARCHAR(191) NOT NULL DEFAULT 'active',
 `verifiedAt` DATETIME(3) NULL, `verificationMethod` VARCHAR(191) NULL, `boundBy` VARCHAR(191) NULL,
 `boundAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `revokedAt` DATETIME(3) NULL, `revokedBy` VARCHAR(191) NULL,
 `auditReason` VARCHAR(200) NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
 UNIQUE INDEX `MemberAccountLink_userId_key` (`userId`), UNIQUE INDEX `MemberAccountLink_customerProfileId_key` (`customerProfileId`),
 INDEX `MemberAccountLink_accountId_status_idx` (`accountId`,`status`), INDEX `MemberAccountLink_identityType_status_createdAt_idx` (`identityType`,`status`,`createdAt`),
 CONSTRAINT `MemberAccountLink_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MemberAccount` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `MemberAccountLink_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `MemberAccountLink_customerProfileId_fkey` FOREIGN KEY (`customerProfileId`) REFERENCES `CustomerProfile` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `MemberBalanceLedger` (
 `id` VARCHAR(191) NOT NULL, `accountId` VARCHAR(191) NOT NULL, `deltaFen` INTEGER NOT NULL, `balanceAfterFen` INTEGER NOT NULL,
 `type` VARCHAR(191) NOT NULL, `status` VARCHAR(191) NOT NULL DEFAULT 'posted', `idempotencyKey` VARCHAR(191) NOT NULL,
 `sourceType` VARCHAR(191) NULL, `sourceId` VARCHAR(191) NULL, `originalLedgerId` VARCHAR(191) NULL,
 `channel` VARCHAR(191) NULL, `operatorId` VARCHAR(191) NULL, `note` VARCHAR(200) NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`),
 UNIQUE INDEX `MemberBalanceLedger_idempotencyKey_key` (`idempotencyKey`), INDEX `MemberBalanceLedger_accountId_createdAt_idx` (`accountId`,`createdAt`),
 INDEX `MemberBalanceLedger_sourceType_sourceId_idx` (`sourceType`,`sourceId`),
 CONSTRAINT `MemberBalanceLedger_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MemberAccount` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `MemberBalanceLedger_originalLedgerId_fkey` FOREIGN KEY (`originalLedgerId`) REFERENCES `MemberBalanceLedger` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `MemberBalanceAllocation` (
 `id` VARCHAR(191) NOT NULL, `ledgerId` VARCHAR(191) NOT NULL, `storedCardId` VARCHAR(191) NOT NULL, `amountFen` INTEGER NOT NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`), INDEX `MemberBalanceAllocation_ledgerId_idx` (`ledgerId`), INDEX `MemberBalanceAllocation_storedCardId_idx` (`storedCardId`),
 CONSTRAINT `MemberBalanceAllocation_ledgerId_fkey` FOREIGN KEY (`ledgerId`) REFERENCES `MemberBalanceLedger` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `MemberBalanceAllocation_storedCardId_fkey` FOREIGN KEY (`storedCardId`) REFERENCES `StoredCard` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `MemberAccountAudit` (
 `id` VARCHAR(191) NOT NULL, `accountId` VARCHAR(191) NOT NULL, `action` VARCHAR(191) NOT NULL,
 `identityType` VARCHAR(191) NULL, `identityId` VARCHAR(191) NULL, `operatorId` VARCHAR(191) NULL, `reason` VARCHAR(200) NULL,
 `metadata` JSON NULL, `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), PRIMARY KEY (`id`), INDEX `MemberAccountAudit_accountId_createdAt_idx` (`accountId`,`createdAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `MemberReconciliationRun` (
 `id` VARCHAR(191) NOT NULL, `status` VARCHAR(191) NOT NULL DEFAULT 'running', `accountCount` INTEGER NOT NULL DEFAULT 0,
 `differenceCount` INTEGER NOT NULL DEFAULT 0, `differenceFen` INTEGER NOT NULL DEFAULT 0,
 `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), `completedAt` DATETIME(3) NULL, `operatorId` VARCHAR(191) NULL,
 `detail` JSON NULL, PRIMARY KEY (`id`), INDEX `MemberReconciliationRun_status_startedAt_idx` (`status`,`startedAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `StoredCard` ADD COLUMN `accountId` VARCHAR(191) NULL, ADD INDEX `StoredCard_accountId_idx` (`accountId`),
 ADD CONSTRAINT `StoredCard_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MemberAccount` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `StoredRecharge` ADD COLUMN `accountId` VARCHAR(191) NULL, ADD COLUMN `idempotencyKey` VARCHAR(191) NULL,
 ADD UNIQUE INDEX `StoredRecharge_idempotencyKey_key` (`idempotencyKey`), ADD INDEX `StoredRecharge_accountId_idx` (`accountId`),
 ADD CONSTRAINT `StoredRecharge_accountId_fkey` FOREIGN KEY (`accountId`) REFERENCES `MemberAccount` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
