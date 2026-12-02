import { db } from '../config/db';
import { Copa } from '../models/Copa';
import { Edicion, EstadoEdicion } from '../models/Edicion';
import { Torneo, EstadoTorneo } from '../models/Torneo';
import { Rol } from '../models/Arquero';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';
import { NOMBRE_COPA_CARPO } from '../utils/copaCarpo';
import { RegistroService } from './RegistroService';

export interface UsuarioActual {
  id: number;
  rol: string;
}

type Datos = Record<string, any>;

// Campos de configuracion que se pueden editar. El año no: identifica la edicion.
const CAMPOS_EDITABLES = ['nombre', 'valorInscripcion'] as const;

const INCLUIR_COPA = { model: Copa, attributes: ['id', 'nombre'] };

const instantanea = (e: Edicion) => ({
  anio: e.anio,
  nombre: e.nombre,
  estado: e.estado,
  valorInscripcion: e.valorInscripcion
});

export class EdicionService {
  static async listar() {
    const ediciones = await Edicion.findAll({ include: [INCLUIR_COPA], order: [['anio', 'DESC']] });
    return { total: ediciones.length, ediciones };
  }

  // Edicion abierta (EN_CURSO): la que usan por defecto la web y los torneos
  // nuevos. Solo puede haber una abierta a la vez; null si todas estan cerradas.
  static async abierta(): Promise<Edicion | null> {
    return Edicion.findOne({ where: { estado: EstadoEdicion.EN_CURSO }, include: [INCLUIR_COPA] });
  }

  // La edicion que la web muestra por defecto: la abierta; si todas estan
  // cerradas, la mas reciente.
  static async vigente() {
    const vigente =
      (await EdicionService.abierta()) ??
      (await Edicion.findOne({ include: [INCLUIR_COPA], order: [['anio', 'DESC']] }));
    if (!vigente) {
      throw new ErrorDeServicio(404, 'Todavía no hay ediciones');
    }
    return vigente;
  }

  // Edicion de un año con los torneos que la componen.
  static async obtenerPorAnio(anio: number) {
    const edicion = await Edicion.findOne({
      where: { anio },
      include: [INCLUIR_COPA, { model: Torneo, where: { activo: true }, required: false }],
      order: [[{ model: Torneo, as: 'torneos' }, 'fechaInicio', 'ASC']]
    });
    if (!edicion) {
      throw new ErrorDeServicio(404, 'Edición no encontrada');
    }
    return edicion;
  }

  // Edicion de la Copa CARPO de un año, o null si todavia no existe (años
  // anteriores a las ediciones).
  static async buscarCopaCarpoPorAnio(anio: number): Promise<Edicion | null> {
    return Edicion.findOne({
      where: { anio },
      include: [{ model: Copa, where: { nombre: NOMBRE_COPA_CARPO }, attributes: [] }]
    });
  }

  // Filtro de torneos de la Copa de un año. Si el año tiene edicion, son los
  // torneos de esa edicion marcados como de la Copa (los demas no suman puntos); si no (años anteriores), se usan los campos
  // esCopaCARPO y anio de siempre.
  static async filtroTorneosCopaCarpo(anio: number): Promise<Record<string, unknown>> {
    const edicion = await EdicionService.buscarCopaCarpoPorAnio(anio);
    return edicion ? { edicionId: edicion.id, esCopaCARPO: true } : { esCopaCARPO: true, anio };
  }

  // Corta si la edicion esta finalizada: no se pueden tocar sus torneos,
  // inscripciones ni resultados.
  static async asegurarAbierta(edicionId: number | null | undefined): Promise<void> {
    if (!edicionId) return;
    const edicion = await Edicion.findByPk(edicionId);
    if (edicion && edicion.estado === EstadoEdicion.FINALIZADA) {
      throw new ErrorDeServicio(
        409,
        `La edición ${edicion.anio} está cerrada: no se pueden modificar sus torneos, inscripciones ni resultados. Un superadmin puede reabrirla.`
      );
    }
  }

  // Crea la edicion de un año. Parte de la edicion anterior (o la indicada en
  // clonarDeAnio): copia el valor de inscripcion. No copia torneos, inscriptos
  // ni resultados. Solo puede haber una edicion abierta: la anterior se cierra
  // antes de abrir la nueva.
  static async crear(datos: Datos, usuario: UsuarioActual) {
    const anio = Number(datos.anio);
    const [copa] = await Copa.findOrCreate({
      where: { nombre: NOMBRE_COPA_CARPO },
      defaults: { nombre: NOMBRE_COPA_CARPO } as any
    });

    if (await Edicion.findOne({ where: { copaId: copa.id, anio } })) {
      throw new ErrorDeServicio(409, `Ya existe la edición ${anio}`);
    }

    const abierta = await EdicionService.abierta();
    if (abierta) {
      throw new ErrorDeServicio(409, `Primero hay que cerrar la edición ${abierta.anio}, que sigue abierta`);
    }

    let origen: Edicion | null = null;
    if (datos.clonarDeAnio !== undefined) {
      origen = await Edicion.findOne({ where: { copaId: copa.id, anio: Number(datos.clonarDeAnio) } });
      if (!origen) {
        throw new ErrorDeServicio(404, `No existe la edición ${datos.clonarDeAnio} para clonar`);
      }
    } else {
      origen = await Edicion.findOne({ where: { copaId: copa.id }, order: [['anio', 'DESC']] });
    }

    const nuevos = {
      copaId: copa.id,
      anio,
      nombre: datos.nombre ?? `${copa.nombre} ${anio}`,
      estado: EstadoEdicion.EN_CURSO,
      valorInscripcion: datos.valorInscripcion ?? origen?.valorInscripcion ?? null
    };

    return db.transaction(async transaction => {
      const edicion = await Edicion.create(nuevos as any, { transaction });
      await RegistroService.registrar(
        {
          usuarioId: usuario.id,
          accion: 'EDICION_CREADA',
          entidad: 'EDICION',
          entidadId: edicion.id,
          nuevo: { ...instantanea(edicion), clonadaDeAnio: origen?.anio ?? null }
        },
        transaction
      );
      return edicion;
    });
  }

  static async actualizar(id: number, datos: Datos, usuario: UsuarioActual) {
    const edicion = await Edicion.findByPk(id);
    if (!edicion) {
      throw new ErrorDeServicio(404, 'Edición no encontrada');
    }
    await EdicionService.asegurarAbierta(edicion.id);

    const cambios: Datos = {};
    for (const campo of CAMPOS_EDITABLES) {
      if (datos[campo] !== undefined) cambios[campo] = datos[campo];
    }

    const anterior = instantanea(edicion);
    return db.transaction(async transaction => {
      await edicion.update(cambios, { transaction });
      await RegistroService.registrar(
        {
          usuarioId: usuario.id,
          accion: 'EDICION_ACTUALIZADA',
          entidad: 'EDICION',
          entidadId: edicion.id,
          anterior,
          nuevo: instantanea(edicion)
        },
        transaction
      );
      return edicion;
    });
  }

  static async cambiarEstado(id: number, nuevoEstado: EstadoEdicion, usuario: UsuarioActual) {
    const edicion = await Edicion.findByPk(id);
    if (!edicion) {
      throw new ErrorDeServicio(404, 'Edición no encontrada');
    }

    const actual = edicion.estado;
    if (nuevoEstado === actual) {
      throw new ErrorDeServicio(409, `La edición ya está en estado ${actual}`);
    }

    const reabre = nuevoEstado === EstadoEdicion.EN_CURSO;
    if (reabre) {
      if (usuario.rol !== Rol.SUPERADMIN) {
        throw new ErrorDeServicio(403, 'Solo un superadmin puede reabrir una edición cerrada');
      }
      const abierta = await EdicionService.abierta();
      if (abierta) {
        throw new ErrorDeServicio(409, `No se puede reabrir: la edición ${abierta.anio} está abierta. Cerrala primero.`);
      }
    }

    if (nuevoEstado === EstadoEdicion.FINALIZADA) {
      const abiertos = await Torneo.count({
        where: { edicionId: edicion.id, estado: EstadoTorneo.ABIERTO, activo: true }
      });
      if (abiertos > 0) {
        throw new ErrorDeServicio(409, `No se puede cerrar la edición: hay ${abiertos} torneo(s) abierto(s). Cerralos primero.`);
      }
    }

    const accion = reabre ? 'EDICION_REABIERTA' : 'EDICION_CERRADA';

    return db.transaction(async transaction => {
      await edicion.update({ estado: nuevoEstado }, { transaction });
      await RegistroService.registrar(
        {
          usuarioId: usuario.id,
          accion,
          entidad: 'EDICION',
          entidadId: edicion.id,
          anterior: { estado: actual },
          nuevo: { estado: nuevoEstado }
        },
        transaction
      );
      return edicion;
    });
  }
}
