import 'dotenv/config';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from './generated/prisma/client';

// Completa la tabla OptionProgram desde el catálogo de Workuse, SIN borrar nada.
// (Antes vaciaba la tabla y dejaba en NULL el User.optionProgramId de todos los participantes;
//  ver migración 20260727155505_consolidate_option_programs. Ahora solo inserta lo que falta.)
// - Los option programs se consolidan por la combinación (programId, shortDatabase).
//   El catálogo externo trae una fila por (país, programa, shortDatabase); al colapsar los
//   países queda una sola fila por (programa, shortDatabase) — ej. un único "CON" por programa.
// - programId del catálogo es un ID EXTERNO: se resuelve contra la BD por idExterno.
// - Los option programs cuyo programa no exista localmente se OMITEN (no se pueden crear sin su FK).
// - Solo inserta en OptionProgram las combinaciones (programId, shortDatabase) que no existan.
//   No borra ni modifica filas existentes, así que ningún User.optionProgramId cambia.

const GENERICS_URL = 'https://secure.workuse.com/api/util/genericos.php';
const APPLY = process.argv.includes('--apply');

interface WorkuseOptionProgram {
  id: number;
  short: string;
  short_Database: string;
  description: string;
  countryId: number;
  programId: number;
}

interface WorkuseGenerics {
  optionPrograms: WorkuseOptionProgram[];
}

const adapter = new PrismaMariaDb({
  host: process.env.HOST_DB!,
  user: process.env.USER_DB!,
  password: process.env.PASSWORD_DB!,
  database: process.env.DATABASE_DB!,
  port: Number(process.env.PORT_DB ?? 3306),
});

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log(`Modo: ${APPLY ? 'APLICAR CAMBIOS' : 'dry-run (sin escribir nada)'}\n`);

  // 1. Traer catálogo externo.
  const res = await fetch(GENERICS_URL);
  if (!res.ok) throw new Error(`Workuse respondió ${res.status} al pedir los genéricos.`);
  const generics = (await res.json()) as WorkuseGenerics;
  const catalog = generics.optionPrograms ?? [];
  console.log(`Option programs en el catálogo externo: ${catalog.length}`);

  // 2. Mapa idExterno -> id local del programa (para resolver el FK program).
  const programs = await prisma.program.findMany({ select: { id: true, idExterno: true } });
  const programByExt = new Map(
    programs.filter((p) => p.idExterno?.trim()).map((p) => [p.idExterno!.trim(), p.id]),
  );

  // 3. Consolidar por (programId, shortDatabase). Se deduplica: varias filas externas de
  //    distintos países caen en la misma fila consolidada.
  const rowByKey = new Map<string, { shortDatabase: string; programId: string; status: boolean }>();
  const skipped: { id: number; description: string; programId: number }[] = [];

  for (const op of catalog) {
    const programId = programByExt.get(String(op.programId));
    if (!programId) {
      skipped.push({ id: op.id, description: op.description, programId: op.programId });
      continue;
    }
    const shortDatabase = String(op.short_Database).trim().toUpperCase();
    const key = `${programId}::${shortDatabase}`;
    if (!rowByKey.has(key)) {
      rowByKey.set(key, { shortDatabase, programId, status: true });
    }
  }
  const rows = [...rowByKey.values()];

  // 4. Estado actual (solo informativo).
  const existing = await prisma.optionProgram.findMany({
    select: { programId: true, shortDatabase: true },
  });
  const existingKeys = new Set(existing.map((e) => `${e.programId}::${e.shortDatabase}`));
  const missing = rows.filter((r) => !existingKeys.has(`${r.programId}::${r.shortDatabase}`));

  console.log(`\nEstado actual en BD:`);
  console.log(`  OptionProgram existentes (se conservan): ${existing.length}`);
  console.log(`\nCatálogo consolidado:`);
  console.log(`  Filas del catálogo procesadas: ${catalog.length}`);
  console.log(`  Consolidadas por programa + shortDatabase: ${rows.length}`);
  console.log(`  Faltantes en BD (se ${APPLY ? 'crearán' : 'crearían'}): ${missing.length}`);
  console.log(`  Omitidas (programa inexistente localmente): ${skipped.length}`);
  if (skipped.length) {
    for (const s of skipped) {
      console.log(`    - id ${s.id} "${s.description}" (programId ext=${s.programId})`);
    }
  }

  if (!APPLY) {
    console.log('\nDry-run: no se creó nada. Corré de nuevo con --apply para ejecutar.');
    return;
  }

  // 5. Aplicar: insertar solo las faltantes. skipDuplicates cubre carreras con autologin,
  //    que también crea opciones bajo demanda contra el mismo índice único.
  const inserted = await prisma.optionProgram.createMany({ data: missing, skipDuplicates: true });

  console.log(`\n✅ Listo.`);
  console.log(`  Creados: ${inserted.count}`);
  console.log(`  Omitidos (programa inexistente localmente): ${skipped.length}`);
  console.log(`\nNo se borró ni modificó ninguna fila existente.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
