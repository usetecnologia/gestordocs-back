-- Consolidación de OptionProgram: ahora se identifica por (programId, shortDatabase).
-- Se eliminan las asociaciones con país y sponsor, y los campos idExterno, name, shortName y hideJobFair.
-- Se conserva la relación con Program y el campo status.
--
-- Consolidación IN SITU, sin vaciar la tabla. La versión anterior hacía `DELETE FROM OptionProgram`
-- y dejaba en NULL el `User.optionProgramId` de todos los participantes (FK ON DELETE SET NULL),
-- a la espera de que se rellenara en el próximo login. En producción eso rompe el deploy: la
-- migración 20260824120000_backfill_procesos copia `User.optionProgramId` a
-- `procesos.option_program_id` (NOT NULL) en el mismo `migrate deploy`, sin logins de por medio,
-- y falla con "Column 'option_program_id' cannot be null". Además se perdía el dato.
--
-- Ahora, por cada grupo (programId, UPPER(TRIM(shortDatabase))) — la misma normalización que usan
-- autologin y la carga masiva al resolver la opción — se elige una fila canónica (MIN(id)), se
-- reapuntan los usuarios a ella y se borran solo las filas duplicadas, que ya no tienen usuarios.
-- Ningún participante pierde su opción de programa.
--
-- Re-ejecutable tras un fallo parcial: la tabla auxiliar se recrea al inicio.

DROP TABLE IF EXISTS `_option_program_canon`;

-- Mapa fila original -> fila canónica de su grupo.
CREATE TABLE `_option_program_canon` AS
SELECT op.`id` AS `old_id`,
       (SELECT MIN(o2.`id`)
          FROM `OptionProgram` o2
         WHERE o2.`programId` = op.`programId`
           AND UPPER(TRIM(o2.`shortDatabase`)) = UPPER(TRIM(op.`shortDatabase`))) AS `canon_id`
  FROM `OptionProgram` op;

-- La fila canónica queda activa si alguna fila del grupo lo estaba.
UPDATE `OptionProgram` op
  JOIN (SELECT c.`canon_id`, MAX(o.`status`) AS `status`
          FROM `_option_program_canon` c
          JOIN `OptionProgram` o ON o.`id` = c.`old_id`
         GROUP BY c.`canon_id`) g ON g.`canon_id` = op.`id`
   SET op.`status` = g.`status`;

-- Reapuntar usuarios de filas duplicadas a la canónica.
UPDATE `User` u
  JOIN `_option_program_canon` c ON c.`old_id` = u.`optionProgramId`
   SET u.`optionProgramId` = c.`canon_id`
 WHERE c.`old_id` <> c.`canon_id`;

-- Borrar solo los duplicados (ya sin usuarios apuntándolos).
DELETE op
  FROM `OptionProgram` op
  JOIN `_option_program_canon` c ON c.`old_id` = op.`id`
 WHERE c.`old_id` <> c.`canon_id`;

-- Normalizar la clave igual que el código (trim + mayúsculas).
UPDATE `OptionProgram` SET `shortDatabase` = UPPER(TRIM(`shortDatabase`));

DROP TABLE `_option_program_canon`;

-- DropForeignKey (country y sponsor; se conserva la de programId)
ALTER TABLE `OptionProgram` DROP FOREIGN KEY IF EXISTS `OptionProgram_countryId_fkey`;
ALTER TABLE `OptionProgram` DROP FOREIGN KEY IF EXISTS `OptionProgram_sponsorId_fkey`;

-- DropIndex (índices implícitos de las FKs eliminadas)
DROP INDEX IF EXISTS `OptionProgram_countryId_fkey` ON `OptionProgram`;
DROP INDEX IF EXISTS `OptionProgram_sponsorId_fkey` ON `OptionProgram`;

-- DropColumn
ALTER TABLE `OptionProgram`
    DROP COLUMN IF EXISTS `idExterno`,
    DROP COLUMN IF EXISTS `name`,
    DROP COLUMN IF EXISTS `shortName`,
    DROP COLUMN IF EXISTS `countryId`,
    DROP COLUMN IF EXISTS `sponsorId`,
    DROP COLUMN IF EXISTS `hideJobFair`;

-- CreateIndex (clave única consolidada por programa + shortDatabase)
CREATE UNIQUE INDEX IF NOT EXISTS `OptionProgram_programId_shortDatabase_key` ON `OptionProgram`(`programId`, `shortDatabase`);
