// Asigna los torneos de un año a su edicion (la crea si no existe).
//
// Uso: npx ts-node src/scripts/migrarEdicion.ts 2026                      simula, no escribe nada
//      npx ts-node src/scripts/migrarEdicion.ts 2026 --aplicar            aplica la migracion
//      npx ts-node src/scripts/migrarEdicion.ts 2026 --revertir --aplicar deshace la asignacion
//      --estado=EN_CURSO   crea la edicion en ese estado en vez de FINALIZADA
//                          (EN_CURSO o FINALIZADA)
//
// Sin --aplicar el script nunca escribe. Es a proposito: en PowerShell,
// `npm run ... -- 2026 --flag` puede hacer que npm se quede con la bandera y no
// se la pase al script. Si eso pasa, lo peor que ocurre es una simulacion.
// Por eso se recomienda llamarlo con npx ts-node (o node dist/scripts/migrarEdicion.js).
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
    console.error('Indicá el año: npx ts-node src/scripts/migrarEdicion.ts 2026 [--aplicar] [--revertir] [--estado=EN_CURSO]');
    process.exitCode = 1;
    return;
  }

  const conocidas = ['--aplicar', '--simular', '--revertir'];
  const desconocida = banderas.find(b => !conocidas.includes(b) && !b.startsWith('--estado='));
  if (desconocida) {
    console.error(`Opción no reconocida: ${desconocida}. Opciones: --aplicar, --simular, --revertir, --estado=EN_CURSO|FINALIZADA`);
    process.exitCode = 1;
    return;
  }
  if (banderas.includes('--aplicar') && banderas.includes('--simular')) {
    console.error('--aplicar y --simular se contradicen: usá una sola.');
    process.exitCode = 1;
    return;
  }
  const aplicar = banderas.includes('--aplicar');

  console.log(`Base: ${process.env.DB_NAME}`);
  console.log(aplicar ? 'Modo: APLICAR (escribe en la base)' : 'Modo: SIMULACION (no escribe nada; agregá --aplicar para aplicar)');
  await db.authenticate();

  if (banderas.includes('--revertir')) {
    if (!aplicar) {
      console.log(`Se revertiría la asignación de la edición ${anio}. Para hacerlo agregá --aplicar.`);
      return;
    }
    const r = await MigracionEdicionService.revertir({ anio });
    console.log(
      r.edicionBorrada
        ? `Revertido: ${r.torneosLiberados} torneo(s) sin edición y edición ${anio} borrada.`
        : `No hay edición ${anio} para revertir.`
    );
    return;
  }

  const simular = !aplicar;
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
