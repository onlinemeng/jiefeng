-- Optional service address for independent offline customer profiles.
-- Incremental only; verify the target schema and _prisma_migrations before applying.
ALTER TABLE `CustomerProfile` ADD COLUMN `address` VARCHAR(200) NULL;
