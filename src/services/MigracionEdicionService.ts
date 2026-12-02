import { Op, WhereOptions, Transaction } from 'sequelize';
import { db } from '../config/db';
import { Copa } from '../models/Copa';
import { Edicion, EstadoEdicion } from '../models/Edicion';
import { Participacion } from '../models/Participacion';
import { Torneo, EstadoTorneo } from '../models/Torneo';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';
import { NOMBRE_COPA_CARPO } from '../utils/copaCarpo';

export { NOMBRE_COPA_CARPO };

export interface ResumenEdicion {
  torneos: number;
  participaciones: number;
  sumaPuntos: number;
  // puntosTotal sumados por arquero ("invitados" agrupa a los que no tienen arquero)
  puntosPorArquero: Record<string, number>;
}

export interface ResultadoMigracion {
  copaCreada: boolean;
  edicionCreada: boolean;
  edicionId: number;
  torneosAsignados: number;
  torneosAbiertos: number;
  antes: ResumenEdicion;
  despues: ResumenEdicion;
  simulado: boolean;
}

interface OpcionesMigracion {
  anio: number;
  copaNombre?: string;
  // Estado con el que se crea la edicion si no existe (por defecto FINALIZADA).
  estado?: EstadoEdicion;
  // Hace todo dentro de una transaccion y la deshace: no escribe nada.
  simular?: boolean;
}

const redondear = (n: number): number => Math.round(n * 1000) / 1000;

// Cuenta torneos, participaciones y puntos de los torneos que cumplen `donde`.
// Es lo que se compara antes y despues de migrar.
const resumir = async (donde: WhereOptions, transaction: Transaction): Promise<ResumenEdicion> => {
  const torneos = await Torneo.findAll({ where: donde, attributes: ['id'], transaction });
  const ids = torneos.map(t => t.id as number);
  const participaciones = ids.length
    ? await Participacion.findAll({
        where: { torneoId: ids },
        attributes: ['arqueroId', 'esInvitado', 'puntosTotal'],
        transaction
      })
    : [];

  const puntosPorArquero: Record<string, number> = {};
  let sumaPuntos = 0;
  for (const p of participaciones) {
    const clave = p.esInvitado || p.arqueroId === null ? 'invitados' : String(p.arqueroId);
    puntosPorArquero[clave] = redondear((puntosPorArquero[clave] ?? 0) + p.puntosTotal);
    sumaPuntos += p.puntosTotal;
  }

  return {
    torneos: torneos.length,
    participaciones: participaciones.length,
    sumaPuntos: redondear(sumaPuntos),
    puntosPorArquero
  };
};

class Simulacion extends Error {
  constructor(public resultado: ResultadoMigracion) {
    super('simulacion');
  }
}

export class MigracionEdicionService {
  // Crea la Copa y la edicion del año indicado (si no existen) y asigna a esa
  // edicion los torneos de ese año que todavia no tienen edicion.
  // Es idempotente: correrla de nuevo no duplica ni cambia nada. Todo ocurre en
  // una transaccion y se verifica que torneos, participaciones y puntos por
  // arquero den exactamente igual antes y despues; si no, se deshace.
  static async migrar(opciones: OpcionesMigracion): Promise<ResultadoMigracion> {
    const { anio, copaNombre = NOMBRE_COPA_CARPO, estado = EstadoEdicion.FINALIZADA, simular = false } = opciones;

    try {
      return await db.transaction(async transaction => {
        // Todos los torneos del año: antes de las ediciones no habia torneos
        // fuera de la Copa, asi que cada torneo del año pertenece a su edicion.
        const filtroCopa = { anio };

        const antes = await resumir(filtroCopa, transaction);

        const [copa, copaCreada] = await Copa.findOrCreate({
          where: { nombre: copaNombre },
          defaults: { nombre: copaNombre } as any,
          transaction
        });
        const [edicion, edicionCreada] = await Edicion.findOrCreate({
          where: { copaId: copa.id, anio },
          defaults: { copaId: copa.id, anio, nombre: `${copaNombre} ${anio}`, estado } as any,
          transaction
        });

        const [torneosAsignados] = await Torneo.update(
          { edicionId: edicion.id },
          { where: { ...filtroCopa, edicionId: null }, transaction }
        );

        // Un torneo de ese año asignado a otra edicion es un dato
        // inconsistente: se corta en vez de adivinar.
        const enOtraEdicion = await Torneo.count({
          where: { ...filtroCopa, edicionId: { [Op.ne]: edicion.id } },
          transaction
        });
        if (enOtraEdicion > 0) {
          throw new ErrorDeServicio(409, `Hay ${enOtraEdicion} torneo(s) de ${anio} asignados a otra edición.`);
        }

        const despues = await resumir({ edicionId: edicion.id }, transaction);

        const igual =
          antes.torneos === despues.torneos &&
          antes.participaciones === despues.participaciones &&
          antes.sumaPuntos === despues.sumaPuntos &&
          JSON.stringify(Object.entries(antes.puntosPorArquero).sort()) ===
            JSON.stringify(Object.entries(despues.puntosPorArquero).sort());
        if (!igual) {
          throw new ErrorDeServicio(
            500,
            `La verificación falló: antes ${JSON.stringify(antes)} / después ${JSON.stringify(despues)}. No se aplicó ningún cambio.`
          );
        }

        const torneosAbiertos = await Torneo.count({
          where: { edicionId: edicion.id, estado: EstadoTorneo.ABIERTO },
          transaction
        });

        const resultado: ResultadoMigracion = {
          copaCreada,
          edicionCreada,
          edicionId: edicion.id,
          torneosAsignados,
          torneosAbiertos,
          antes,
          despues,
          simulado: simular
        };

        if (simular) {
          throw new Simulacion(resultado);
        }
        return resultado;
      });
    } catch (error) {
      if (error instanceof Simulacion) {
        return error.resultado;
      }
      throw error;
    }
  }

  // Reversa de migrar: los torneos vuelven a quedar sin edicion y se borra la
  // edicion (y la Copa si se quedo sin ediciones). No toca esCopaCARPO, anio
  // ni ninguna participacion.
  static async revertir(opciones: { anio: number; copaNombre?: string }): Promise<{ torneosLiberados: number; edicionBorrada: boolean }> {
    const { anio, copaNombre = NOMBRE_COPA_CARPO } = opciones;

    return db.transaction(async transaction => {
      const copa = await Copa.findOne({ where: { nombre: copaNombre }, transaction });
      const edicion = copa ? await Edicion.findOne({ where: { copaId: copa.id, anio }, transaction }) : null;
      if (!copa || !edicion) {
        return { torneosLiberados: 0, edicionBorrada: false };
      }

      const [torneosLiberados] = await Torneo.update(
        { edicionId: null },
        { where: { edicionId: edicion.id }, transaction }
      );
      await edicion.destroy({ transaction });
      if ((await Edicion.count({ where: { copaId: copa.id }, transaction })) === 0) {
        await copa.destroy({ transaction });
      }
      return { torneosLiberados, edicionBorrada: true };
    });
  }
}
