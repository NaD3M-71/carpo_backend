// Verificacion de SOLO LECTURA: recalcula los puntos de cada participacion con
// REGLAS_PUNTAJE y los compara con los guardados (puntosBase y puntosTotal).
// No escribe nada. Sirve para comprobar que las reglas actuales reproducen los
// puntos historicos antes de migrar una edicion (ver docs/puntaje.md).
//
// Uso: npm run verificar:puntos
// Termina con codigo 1 si encuentra diferencias.
import { db } from '../config/db';
import { Participacion } from '../models/Participacion';
import { Torneo } from '../models/Torneo';
import { CopaService } from '../services/CopaService';

// Las columnas de puntos son FLOAT: se compara con una tolerancia chica.
const TOLERANCIA = 0.001;

const distintos = (a: number, b: number): boolean => Math.abs(a - b) > TOLERANCIA;

async function main(): Promise<void> {
  console.log(`Base: ${process.env.DB_NAME} (solo lectura)`);
  await db.authenticate();

  const participaciones = await Participacion.findAll({
    include: [{ model: Torneo, attributes: ['id', 'nombre', 'anio', 'estado', 'esCopaCARPO'] }],
    order: [['id', 'ASC']]
  });

  let coinciden = 0;
  const sinResultados: string[] = [];
  const diferencias: string[] = [];

  for (const p of participaciones) {
    const torneo = p.torneo;
    const donde = `participacion ${p.id} (torneo ${torneo.id} "${torneo.nombre}", ${torneo.anio}, ${torneo.estado})`;

    // Sin resultados cargados todavia: los puntos guardados son 0 y el torneo
    // aun no los calculo. No es una diferencia, pero se informa.
    const sinCargar = p.puntosBase === 0 && p.puntosTotal === 0 && !p.medalla && !p.esMejorClasificacion;
    if (sinCargar) {
      sinResultados.push(donde);
      continue;
    }

    const esperado = CopaService.calcularPuntos({
      medalla: p.medalla,
      esMejorClasificacion: p.esMejorClasificacion,
      puntosExtra: p.puntosExtra
    });

    if (distintos(esperado.puntosBase, p.puntosBase) || distintos(esperado.puntosTotal, p.puntosTotal)) {
      diferencias.push(
        `${donde}: guardado base=${p.puntosBase} total=${p.puntosTotal}, ` +
        `recalculado base=${esperado.puntosBase} total=${esperado.puntosTotal}`
      );
    } else {
      coinciden += 1;
    }
  }

  // Participaciones sin arquero que no son de invitados: quedan fuera de las tablas.
  const huerfanas = await Participacion.count({ where: { arqueroId: null, esInvitado: false } });

  console.log(`Participaciones revisadas: ${participaciones.length}`);
  console.log(`Participaciones sin arquero (no invitados): ${huerfanas}`);
  console.log(`Coinciden con el recalculo: ${coinciden}`);
  console.log(`Sin resultados cargados (puntos en 0): ${sinResultados.length}`);
  sinResultados.forEach(linea => console.log(`  ${linea}`));
  console.log(`Con diferencias: ${diferencias.length}`);
  diferencias.forEach(linea => console.log(`  ${linea}`));

  if (diferencias.length > 0) {
    process.exitCode = 1;
  }
}

main()
  .catch(error => {
    console.error('Error al verificar los puntos:', error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
