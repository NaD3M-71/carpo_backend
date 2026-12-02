import { Torneo } from '../models/Torneo';
import { CategoriaModalidad } from '../models/CategoriaModalidad';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';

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
    return Torneo.create(soloEscribibles(datos) as any);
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
      where: { esCopaCARPO: true, anio, activo: true },
      order: [['fechaInicio', 'ASC']]
    });
    return { anio, copa: 'Copa CARPO', total: torneos.length, torneos };
  }

  static async actualizar(id: string | number, datos: DatosTorneo) {
    const torneo = await TorneoService.obtener(id);
    await torneo.update(soloEscribibles(datos));
    return torneo;
  }

  // Baja logica: el torneo queda inactivo pero conserva sus participaciones.
  static async eliminar(id: string | number): Promise<void> {
    const torneo = await TorneoService.obtener(id);
    await torneo.update({ activo: false });
  }

  static async categoriasPorModalidad(modalidad: string) {
    return CategoriaModalidad.findAll({ where: { modalidad } });
  }
}
