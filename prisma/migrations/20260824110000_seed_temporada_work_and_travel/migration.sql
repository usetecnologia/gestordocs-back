-- Temporada inicial "2026 - 2027" (activa) para Work and Travel USA.
--
-- La tabla `Temporada` nace vacía en 20260727171355_create_temporada. En producción todo se aplica
-- en un solo `migrate deploy`, sin pasar por la UI, así que el backfill siguiente
-- (20260824120000_backfill_procesos) no encontraba ninguna temporada activa y dejaba
-- `procesos.temporada_id` en NULL para todos los participantes. Esta migración la crea antes.
--
-- El programa se resuelve por `Program.idExterno = '1'` (ID estable de Workuse para
-- Work and Travel USA), no por UUID, que cambia entre bases.
--
-- Idempotente: si ya existe una temporada con ese nombre para el programa (p. ej. en testdocs,
-- creada desde la UI), no inserta nada. Internship USA y Trainee USA quedan sin temporada a
-- propósito: su `temporada_id` en el backfill queda NULL, que es nullable.

INSERT INTO `Temporada` (`id`, `programId`, `name`, `status`, `createAt`, `updateAt`)
SELECT UUID_v4(), p.`id`, '2026 - 2027', 1, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
  FROM `Program` p
 WHERE p.`idExterno` = '1'
   AND NOT EXISTS (
        SELECT 1 FROM `Temporada` t
         WHERE t.`programId` = p.`id`
           AND t.`name` = '2026 - 2027'
   );
