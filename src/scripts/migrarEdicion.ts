// Asigna los torneos de la Copa de un año a su edicion (la crea si no existe).
//
// Uso: npm run migrar:edicion -- 2026 --simular    muestra que haria, sin escribir nada
//      npm run migrar:edicion -- 2026              aplica la migracion
//      npm run migrar:edicion -- 2026 --revertir   deshace la asignacion
//      --estado=EN_CURSO   crea la edicion en ese estado en vez de FINALIZADA
//                          (BORRADOR, INSCRIPCION_ABIERTA, EN_CURSO o FINALIZADA)
//
// Antes de aplicar sobre datos reales: respaldo verificado (docs/respaldo.md).
import { db } from '../config/db';
import { EstadoEdicion } from '../models/Edicion';
import { MigracionEdicionService } from '../services/MigracionEdicionService';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';

async function main(): Promise<void> {
  const [anioArg, ...banderas] = process.argv.slice(2);
  const anio = Number(anioArg);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    console.error('Indicá el año: npm run migrar:edicion -- 2026 [--simular | --revertir]');
    process.exitCode = 1;
    return;
  }

  console.log(`Base: ${process.env.DB_NAME}`);
  await db.authenticate();

  if (banderas.includes('--revertir')) {
    const r = await MigracionEdicionService.revertir({ anio });
    console.log(
      r.edicionBorrada
        ? `Revertido: ${r.torneosLiberados} torneo(s) sin edición y edición ${anio} borrada.`
        : `No hay edición ${anio} para revertir.`
    );
    return;
  }

  const simular = banderas.includes('--simular');
  const estadoArg = banderas.find(b => b.startsWith('--estado='))?.split('=')[1];
  if (estadoArg && !Object.values(EstadoEdicion).includes(estadoArg as EstadoEdicion)) {
    console.error(`Estado no válido. Usá: ${Object.values(EstadoEdicion).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const r = await MigracionEdicionService.migrar({ anio, simular, estado: estadoArg as EstadoEdicion | undefined });

  console.log(simular ? 'SIMULACIÓN (no se escribió nada)' : 'Migración aplicada');
  console.log(`Copa creada: ${r.copaCreada ? 'sí' : 'ya existía'}`);
  console.log(`Edición ${anio} creada: ${r.edicionCreada ? 'sí' : 'ya existía'} (id ${r.edicionId})`);
  console.log(`Torneos asignados ahora: ${r.torneosAsignados}`);
  console.log(`Antes:   ${r.antes.torneos} torneos, ${r.antes.participaciones} participaciones, ${r.antes.sumaPuntos} puntos`);
  console.log(`Después: ${r.despues.torneos} torneos, ${r.despues.participaciones} participaciones, ${r.despues.sumaPuntos} puntos`);
  console.log('Puntos por arquero idénticos antes y después: sí');
  if (r.torneosAbiertos > 0) {
    console.log(
      `ATENCIÓN: ${r.torneosAbiertos} torneo(s) de la edición siguen ABIERTOS. Si el año todavía no terminó, ` +
      'creá la edición con --estado=EN_CURSO (o cerrá los torneos antes de migrar).'
    );
  }
}

main()
  .catch(error => {
    if (error instanceof ErrorDeServicio) {
      console.error(`Error: ${error.message}`);
    } else {
      console.error('Error al migrar la edición:', error);
    }
    process.exitCode = 1;
  })
  .finally(() => db.close());
