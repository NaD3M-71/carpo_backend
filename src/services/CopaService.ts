import { Arquero, CategoriaGeneral, Sexo, TipoArco } from '../models/Arquero';
import { CategoriaModalidad } from '../models/CategoriaModalidad';
import { Medalla, Participacion } from '../models/Participacion';
import { Torneo } from '../models/Torneo';
import { REGLAS_PUNTAJE } from './reglasPuntaje';
import { EdicionService } from './EdicionService';

export interface DatosPuntaje {
  medalla?: Medalla | null;
  esMejorClasificacion?: boolean | null;
  puntosExtra?: number | null;
}

interface FilaAcumulada {
  arqueroId: number;
  arquero: string;
  sexo: Sexo;
  puntosTotal: number;
  torneosParticipados: number;
}

// Los empates en puntos quedan ordenados por id de arquero (el orden en que
// JavaScript recorre un objeto con claves numericas). Se mantiene asi para que
// las tablas den igual que antes de pasar a servicio.
const ordenarYNumerar = <T extends { puntosTotal: number }>(porArquero: Record<number, T>) =>
  Object.values(porArquero)
    .sort((a, b) => b.puntosTotal - a.puntosTotal)
    .map((fila, index) => ({ posicion: index + 1, ...fila }));

export class CopaService {
  // Calcula los puntos de una participacion con REGLAS_PUNTAJE (ver docs/puntaje.md):
  //   puntosBase = participar + medalla + mejor clasificacion
  //   puntosExtra: ajuste manual del admin, suma al total pero no a la base
  static calcularPuntos(datos: DatosPuntaje): { puntosBase: number; puntosTotal: number } {
    let puntosBase = REGLAS_PUNTAJE.porParticipar;

    if (datos.medalla) {
      puntosBase += REGLAS_PUNTAJE.porMedalla[datos.medalla] ?? 0;
    }

    if (datos.esMejorClasificacion) {
      puntosBase += REGLAS_PUNTAJE.porMejorClasificacion;
    }

    return {
      puntosBase,
      puntosTotal: puntosBase + (datos.puntosExtra || 0)
    };
  }

  // Tabla general del año: suma de puntos por arquero en torneos de la Copa.
  // Los invitados no suman a la Copa anual, quedan afuera. Cada fila lleva los
  // arcos con los que el arquero tiro en la temporada (segun cada participacion,
  // no segun el perfil).
  static async tablaGeneral(anio: number) {
    const participaciones = await Participacion.findAll({
      where: { esInvitado: false },
      include: [
        {
          model: Torneo,
          where: await EdicionService.filtroTorneosCopaCarpo(anio),
          attributes: ['id', 'nombre']
        },
        {
          model: Arquero,
          required: true, // excluye participaciones sin arquero: no suman a la Copa
          attributes: ['id', 'nombre', 'apellido', 'sexo']
        }
      ],
      attributes: ['arqueroId', 'puntosTotal', 'tipoArco']
    });

    const porArquero: Record<number, {
      arqueroId: number;
      arquero: string;
      sexo: Sexo;
      puntosTotal: number;
      torneosParticipados: number;
      arcos: TipoArco[];
    }> = {};

    for (const p of participaciones) {
      // Participaciones huerfanas (arquero borrado antes de que se bloqueara el
      // borrado con historial): no hay a quien asignarlas, se omiten.
      if (!p.arquero) continue;
      const arqueroId = p.arqueroId as number;
      const arquero = p.arquero as Arquero;

      if (!porArquero[arqueroId]) {
        porArquero[arqueroId] = {
          arqueroId,
          arquero: `${arquero.nombre} ${arquero.apellido}`,
          sexo: arquero.sexo,
          puntosTotal: 0,
          torneosParticipados: 0,
          arcos: []
        };
      }

      porArquero[arqueroId].puntosTotal += p.puntosTotal;
      porArquero[arqueroId].torneosParticipados += 1;
      if (!porArquero[arqueroId].arcos.includes(p.tipoArco)) {
        porArquero[arqueroId].arcos.push(p.tipoArco);
      }
    }

    const tablaGeneral = ordenarYNumerar(porArquero);
    return { anio, total: tablaGeneral.length, tablaGeneral };
  }

  // Tabla del año para un tipo de arco, separada en SENIOR y ESCUELA, con
  // filtro opcional por sexo.
  static async tablaPorCategoria(anio: number, tipoArco: string, sexo?: string) {
    const whereParticipacion: Record<string, unknown> = { tipoArco, esInvitado: false };
    if (sexo) {
      whereParticipacion.sexo = sexo;
    }

    const participaciones = await Participacion.findAll({
      where: whereParticipacion,
      include: [
        {
          model: Torneo,
          where: await EdicionService.filtroTorneosCopaCarpo(anio),
          attributes: ['id', 'nombre']
        },
        {
          model: Arquero,
          required: true, // excluye participaciones sin arquero: no suman a la Copa
          attributes: ['id', 'nombre', 'apellido', 'sexo']
        },
        {
          model: CategoriaModalidad,
          as: 'categoriaEspecifica',
          attributes: ['categoriaGeneral']
        }
      ],
      attributes: ['arqueroId', 'puntosTotal', 'sexo']
    });

    const separadas: Record<CategoriaGeneral, Record<number, FilaAcumulada>> = {
      [CategoriaGeneral.SENIOR]: {},
      [CategoriaGeneral.ESCUELA]: {}
    };

    for (const p of participaciones) {
      if (!p.arquero) continue; // huerfana: ver tablaGeneral
      const categoria = p.categoriaEspecifica.categoriaGeneral as CategoriaGeneral;
      const arqueroId = p.arqueroId as number;
      const arquero = p.arquero as Arquero;

      if (!separadas[categoria][arqueroId]) {
        separadas[categoria][arqueroId] = {
          arqueroId,
          arquero: `${arquero.nombre} ${arquero.apellido}`,
          // sexo con el que se inscribio en esa participacion (puede diferir del perfil)
          sexo: p.sexo ?? arquero.sexo,
          puntosTotal: 0,
          torneosParticipados: 0
        };
      }

      separadas[categoria][arqueroId].puntosTotal += p.puntosTotal;
      separadas[categoria][arqueroId].torneosParticipados += 1;
    }

    const senior = ordenarYNumerar(separadas[CategoriaGeneral.SENIOR]);
    const escuela = ordenarYNumerar(separadas[CategoriaGeneral.ESCUELA]);

    return {
      anio,
      tipoArco,
      filtroSexo: sexo || 'Todos',
      senior: { total: senior.length, ranking: senior },
      escuela: { total: escuela.length, ranking: escuela }
    };
  }
}
