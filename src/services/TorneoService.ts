import { Torneo } from '../models/Torneo';
import { Edicion } from '../models/Edicion';
import { CategoriaModalidad } from '../models/CategoriaModalidad';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';
import { EdicionService } from './EdicionService';

type DatosTorneo = Record<string, any>;

// Campos que se pueden escribir desde la API. Deja afuera id y las marcas de
// tiempo, que no deben poder pisarse desde el cuerpo de la request.
const CAMPOS_ESCRIBIBLES = [
  'nombre',
  'descripcion',
  'modalidad',
  'fechaInicio',
  'fechaFin',
  'fechaLimiteInscripcion',
  'lugar',
  'esCopaCARPO',
  'anio',
  'edicionId',
  'estado',
  'activo'
] as const;

const soloEscribibles = (datos: DatosTorneo): DatosTorneo => {
  const limpio: DatosTorneo = {};
  for (const campo of CAMPOS_ESCRIBIBLES) {
    if (datos[campo] !== undefined) {
      limpio[campo] = datos[campo];
    }
  }
  return limpio;
};

export class TorneoService {
  static async crear(datos: DatosTorneo) {
    const limpio = soloEscribibles(datos);
    await TorneoService.vincularEdicion(limpio);
    if (limpio.edicionId === undefined) limpio.edicionId = null;
    return Torneo.create(limpio as any);
  }

  // Deja el torneo vinculado a su edicion con esCopaCARPO y anio coherentes:
  // - si se indica edicionId, esa es su edicion y el año es el de la edicion;
  // - todo torneo pertenece a una edicion, sea o no de la Copa (esCopaCARPO
  //   solo decide si suma puntos): sin edicion indicada, con año explicito se
  //   usa la edicion de ese año (si existe); sin año, la edicion abierta;
  // - no se puede crear ni mover un torneo a una edicion cerrada.
  private static async vincularEdicion(datos: DatosTorneo, actual?: Torneo): Promise<void> {
    const edicionId = datos.edicionId !== undefined ? datos.edicionId : actual?.edicionId ?? null;
    const anio = datos.anio ?? actual?.anio;

    let edicion: Edicion | null = null;
    if (edicionId) {
      edicion = await Edicion.findByPk(edicionId);
      if (!edicion) {
        throw new ErrorDeServicio(400, 'La edición indicada no existe');
      }
      if (datos.anio !== undefined && Number(datos.anio) !== edicion.anio) {
        throw new ErrorDeServicio(400, `El año del torneo lo define su edición (${edicion.anio})`);
      }
    } else if (anio) {
      edicion = await EdicionService.buscarCopaCarpoPorAnio(Number(anio));
    } else {
      edicion = await EdicionService.abierta();
    }
    if (!edicion) return;

    await EdicionService.asegurarAbierta(edicion.id);
    datos.edicionId = edicion.id;
    datos.anio = edicion.anio;
  }

  static async listarActivos() {
    const torneos = await Torneo.findAll({
      where: { activo: true },
      order: [['fechaInicio', 'DESC']]
    });
    return { total: torneos.length, torneos };
  }

  static async obtener(id: string | number) {
    const torneo = await Torneo.findByPk(id);
    if (!torneo) {
      throw new ErrorDeServicio(404, 'Torneo no encontrado');
    }
    return torneo;
  }

  static async listarPorAnio(anio: number) {
    const torneos = await Torneo.findAll({
      where: { anio, activo: true },
      order: [['fechaInicio', 'ASC']]
    });
    return { anio, total: torneos.length, torneos };
  }

  static async listarCopaCarpoPorAnio(anio: number) {
    const torneos = await Torneo.findAll({
      where: { ...(await EdicionService.filtroTorneosCopaCarpo(anio)), activo: true },
      order: [['fechaInicio', 'ASC']]
    });
    return { anio, copa: 'Copa CARPO', total: torneos.length, torneos };
  }

  static async actualizar(id: string | number, datos: DatosTorneo) {
    const torneo = await TorneoService.obtener(id);
    await EdicionService.asegurarAbierta(torneo.edicionId);
    const cambios = soloEscribibles(datos);
    await TorneoService.vincularEdicion(cambios, torneo);
    await torneo.update(cambios);
    return torneo;
  }

  // Baja logica: el torneo queda inactivo pero conserva sus participaciones.
  static async eliminar(id: string | number): Promise<void> {
    const torneo = await TorneoService.obtener(id);
    await EdicionService.asegurarAbierta(torneo.edicionId);
    await torneo.update({ activo: false });
  }

  static async categoriasPorModalidad(modalidad: string) {
    return CategoriaModalidad.findAll({ where: { modalidad } });
  }
}
