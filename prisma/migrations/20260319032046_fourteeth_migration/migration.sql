/*
  Warnings:

  - You are about to drop the column `dermatologistId` on the `user` table. All the data in the column will be lost.
  - The values [DERMATOLOGISTS] on the enum `User_role` will be removed. If these variants are still used in the database, this will fail.

*/
-- DropIndex
DROP INDEX `User_dermatologistId_key` ON `user`;

-- AlterTable
ALTER TABLE `user` DROP COLUMN `dermatologistId`,
    MODIFY `role` ENUM('USER', 'DERMATOLOGIST', 'ADMIN') NOT NULL;
