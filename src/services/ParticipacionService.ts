import { UniqueConstraintError } from 'sequelize';
import { db } from '../config/db';
import { Arquero, Rol } from '../models/Arquero';
import { Torneo, EstadoTorneo } from '../models/Torneo';
import { Participacion } from '../models/Participacion';
import { CategoriaModalidad } from '../models/CategoriaModalidad';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';
import { CopaService } from './CopaService';
import { EdicionService } from './EdicionService';

export interface UsuarioActual {
  id: number;
  rol: string;
}

export interface DatosInscripcion {
  torneoId: number;
  arqueroId?: number | null;
  categoriaEspecificaId: number;
  tipoArco?: string;
  sexo?: string;
  esInvitado?: boolean;
  invitadoNombre?: string;
  invitadoApellido?: string;
}

export interface PuntajeCargado {
  id: number;
  puntajeClasificacion?: number | null;
  posicionClasificacion?: number | null;
  posicionFinal?: number | null;
  medalla?: Participacion['medalla'];
  esMejorClasificacion?: boolean;
  puntosExtra?: number;
}

const esAdmin = (usuario: UsuarioActual) =>
  usuario.rol === Rol.ADMIN || usuario.rol === Rol.SUPERADMIN;

export class ParticipacionService {
  // Un socio solo puede inscribirse a si mismo. Inscribir a otro arquero o a un
  // invitado es cosa de un ADMIN/SUPERADMIN (formulario de inscripcion admin).
  static async inscribir(datos: DatosInscripcion, usuario: UsuarioActual) {
    const {
      torneoId,
      arqueroId,
      categoriaEspecificaId,
      tipoArco,
      sexo,
      invitadoNombre,
      invitadoApellido
    } = datos;
    const invitado = !!datos.esInvitado;

    if (!esAdmin(usuario)) {
      if (invitado) {
        throw new ErrorDeServicio(403, 'Solo un administrador puede inscribir invitados');
      }
      if (Number(arqueroId) !== usuario.id) {
        throw new ErrorDeServicio(403, 'Solo un administrador puede inscribir a otro arquero');
      }
    }

    const torneo = await Torneo.findByPk(torneoId);
    if (!torneo) {
      throw new ErrorDeServicio(404, 'Torneo no encontrado');
    }

    await EdicionService.asegurarAbierta(torneo.edicionId);

    if (torneo.estado === EstadoTorneo.CERRADO) {
      throw new ErrorDeServicio(400, 'El torneo está cerrado o cancelado, no se permiten inscripciones');
    }

    const categoria = await CategoriaModalidad.findByPk(categoriaEspecificaId);
    if (!categoria) {
      throw new ErrorDeServicio(404, 'Categoría no encontrada');
    }

    if (categoria.modalidad !== torneo.modalidad) {
      throw new ErrorDeServicio(
        400,
        `La categoría no corresponde a la modalidad del torneo (${torneo.modalidad})`
      );
    }

    // Invitado: no tiene fila en `arqueros`, se guarda el nombre directo en la
    // participacion. No se chequea duplicado: un invitado no tiene identidad
    // estable entre inscripciones.
    if (invitado) {
      return Participacion.create({
        arqueroId: null,
        torneoId,
        categoriaEspecificaId,
        esInvitado: true,
        invitadoNombre,
        invitadoApellido,
        tipoArco,
        sexo
      } as any);
    }

    const arquero = await Arquero.findByPk(arqueroId as number);
    if (!arquero) {
      throw new ErrorDeServicio(404, 'Arquero no encontrado');
    }

    const yaInscrito = await Participacion.findOne({ where: { arqueroId, torneoId } });
    if (yaInscrito) {
      throw new ErrorDeServicio(409, 'El arquero ya está inscrito en este torneo');
    }

    try {
      return await Participacion.create({
        arqueroId,
        torneoId,
        categoriaEspecificaId,
        tipoArco: tipoArco || arquero.tipoArco, // usa el del arquero si no se especifica
        sexo: sexo || arquero.sexo
      } as any);
    } catch (error) {
      // dos inscripciones simultaneas: la segunda choca con el indice unico
      if (error instanceof UniqueConstraintError) {
        throw new ErrorDeServicio(409, 'El arquero ya está inscrito en este torneo');
      }
      throw error;
    }
  }

  // Un socio solo puede desinscribir su propia participacion y mientras el
  // torneo siga abierto; un ADMIN/SUPERADMIN puede desinscribir cualquiera
  // (por ejemplo a quien no asistio).
  static async desinscribir(id: string | number, usuario: UsuarioActual): Promise<void> {
    const participacion = await Participacion.findByPk(id, { include: [Torneo] });
    if (!participacion) {
      throw new ErrorDeServicio(404, 'Participación no encontrada');
    }

    await EdicionService.asegurarAbierta(participacion.torneo?.edicionId);

    if (!esAdmin(usuario)) {
      if (participacion.arqueroId !== usuario.id) {
        throw new ErrorDeServicio(403, 'Solo un administrador puede desinscribir a otro arquero');
      }
      if (participacion.torneo?.estado === EstadoTorneo.CERRADO) {
        throw new ErrorDeServicio(403, 'El torneo está cerrado, solo un administrador puede desinscribir');
      }
    }

    await participacion.destroy();
  }

  static async listarPorTorneo(torneoId: string | number) {
    const participaciones = await Participacion.findAll({
      where: { torneoId },
      include: [
        {
          model: Arquero,
          attributes: ['id', 'nombre', 'apellido', 'tipoArco', 'categoriaGeneral', 'sexo']
        },
        {
          model: CategoriaModalidad,
          as: 'categoriaEspecifica',
          attributes: ['id', 'nombre', 'categoriaGeneral', 'requiereSexo', 'distancia']
        }
      ],
      order: [
        ['categoriaEspecificaId', 'ASC'],
        ['posicionFinal', 'ASC']
      ]
    });
    return { total: participaciones.length, participaciones };
  }

  static async listarPorArquero(arqueroId: string | number) {
    const participaciones = await Participacion.findAll({
      where: { arqueroId },
      include: [
        {
          model: Torneo,
          attributes: ['id', 'nombre', 'modalidad', 'fechaInicio', 'esCopaCARPO', 'anio']
        },
        {
          model: CategoriaModalidad,
          as: 'categoriaEspecifica',
          attributes: ['id', 'nombre', 'categoriaGeneral']
        }
      ],
      order: [['createdAt', 'DESC']]
    });
    return { total: participaciones.length, participaciones };
  }

  // Carga los resultados de varias participaciones de un torneo y recalcula sus
  // puntos. Es todo o nada: si alguna participacion no existe o no es de ese
  // torneo, no se guarda ninguna.
  static async cargarResultados(torneoId: string | number, puntajes: PuntajeCargado[]) {
    const torneo = await Torneo.findByPk(Number(torneoId));
    if (torneo) {
      await EdicionService.asegurarAbierta(torneo.edicionId);
    }

    const ids = puntajes.map(p => Number(p.id)).filter(id => Number.isInteger(id));
    const existentes = await Participacion.findAll({
      where: { id: ids, torneoId: Number(torneoId) }
    });
    const porId = new Map(existentes.map(p => [p.id as number, p]));

    for (const puntaje of puntajes) {
      if (!porId.has(Number(puntaje.id))) {
        throw new ErrorDeServicio(404, 'Participación no encontrada');
      }
    }

    return db.transaction(async transaction => {
      const resultados = [];

      for (const puntaje of puntajes) {
        const participacion = porId.get(Number(puntaje.id))!;

        const medalla = puntaje.medalla ?? participacion.medalla;
        const esMejorClasificacion = puntaje.esMejorClasificacion ?? participacion.esMejorClasificacion;
        const puntosExtra = puntaje.puntosExtra ?? participacion.puntosExtra;

        await participacion.update(
          {
            puntajeClasificacion: puntaje.puntajeClasificacion ?? participacion.puntajeClasificacion,
            posicionClasificacion: puntaje.posicionClasificacion ?? participacion.posicionClasificacion,
            posicionFinal: puntaje.posicionFinal ?? participacion.posicionFinal,
            medalla,
            esMejorClasificacion,
            puntosExtra,
            ...CopaService.calcularPuntos({ medalla, esMejorClasificacion, puntosExtra })
          },
          { transaction }
        );

        resultados.push({
          id: participacion.id,
          puntosBase: participacion.puntosBase,
          puntosTotal: participacion.puntosTotal
        });
      }

      return resultados;
    });
  }
}
