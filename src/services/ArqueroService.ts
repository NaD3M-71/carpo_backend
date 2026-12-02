import bcrypt from 'bcrypt';
import { Op } from 'sequelize';
import { Arquero } from '../models/Arquero';
import { Participacion } from '../models/Participacion';
import { sanitizeBioHtml } from '../utils/sanitizeBio';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';

// Los datos entran ya validados por express-validator en la ruta.
type DatosArquero = Record<string, any>;

// Campos "de arqueria" seguros para mostrar publicamente, sin datos personales
// (nada de dni, email, telefono, direccion, fechaNacimiento, cuotas, etc.)
const CAMPOS_PUBLICOS_DETALLE = [
  'id',
  'nombre',
  'apellido',
  'tipoArco',
  'lateralidad',
  'categoriaGeneral',
  'sexo',
  'edadCategoria',
  'bio',
  'fotoUrl'
] as const;

// Datos que el propio arquero puede editar de su perfil. email, dni, password,
// rol, isActive y las cuotas se administran por otras vias.
const CAMPOS_EDITABLES_PERFIL = [
  'nombre',
  'apellido',
  'bio',
  'tipoArco',
  'lateralidad',
  'categoriaGeneral',
  'sexo',
  'telefono',
  'direccion',
  'fechaNacimiento'
] as const;

const LIMITE_LISTADO = 25;

// Nunca se devuelve la contraseña ni el token de recuperacion.
const sinDatosSensibles = (arquero: Arquero) => {
  const { password: _, token: __, tokenExpiration: ___, ...resto } = arquero.toJSON();
  return resto;
};

export class ArqueroService {
  static async registrar(datos: DatosArquero) {
    const { password, ...data } = datos;

    if (data.bio !== undefined) {
      data.bio = sanitizeBioHtml(data.bio);
    }

    const emailExiste = await Arquero.findOne({ where: { email: data.email } });
    if (emailExiste) {
      throw new ErrorDeServicio(409, 'El email ya está registrado');
    }

    if (data.dni) {
      const dniExiste = await Arquero.findOne({ where: { dni: data.dni } });
      if (dniExiste) {
        throw new ErrorDeServicio(409, 'El DNI ya está registrado');
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const nuevoArquero = await Arquero.create({ ...data, password: hashedPassword });

    return sinDatosSensibles(nuevoArquero);
  }

  // Listado publico paginado: solo id, nombre y apellido de socios activos.
  static async listar(page: number, search: string) {
    const where = search
      ? {
          [Op.and]: [
            { isActive: true },
            {
              [Op.or]: [
                { nombre: { [Op.like]: `%${search}%` } },
                { apellido: { [Op.like]: `%${search}%` } }
              ]
            }
          ]
        }
      : { isActive: true };

    const { rows: arqueros, count: total } = await Arquero.findAndCountAll({
      where,
      attributes: ['id', 'nombre', 'apellido'],
      order: [['apellido', 'ASC'], ['nombre', 'ASC']],
      limit: LIMITE_LISTADO,
      offset: (page - 1) * LIMITE_LISTADO
    });

    return {
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / LIMITE_LISTADO)),
      arqueros
    };
  }

  // Vista publica: solo datos de arqueria y bio, nunca datos personales.
  // Es la misma para cualquiera que la consulte, este o no logueado.
  static async obtenerPublico(id: string | number) {
    const arquero = await Arquero.findByPk(id, {
      attributes: [...CAMPOS_PUBLICOS_DETALLE, 'isActive']
    });

    if (!arquero || !arquero.isActive) {
      throw new ErrorDeServicio(404, 'Arquero no encontrado');
    }

    const datos = arquero.toJSON() as Record<string, unknown>;
    const publico: Record<string, unknown> = {};
    for (const campo of CAMPOS_PUBLICOS_DETALLE) {
      publico[campo] = datos[campo];
    }
    return publico;
  }

  // Vista completa para ADMIN/SUPERADMIN. No filtra por isActive: el admin
  // tambien necesita ver socios dados de baja.
  static async obtenerCompleto(id: string | number) {
    const arquero = await Arquero.findByPk(id, {
      attributes: { exclude: ['password', 'token', 'tokenExpiration'] }
    });

    if (!arquero) {
      throw new ErrorDeServicio(404, 'Arquero no encontrado');
    }
    return arquero;
  }

  static async actualizar(id: string | number, datos: DatosArquero) {
    const { password, email, dni, ...data } = datos;

    const arquero = await Arquero.findByPk(id);
    if (!arquero) {
      throw new ErrorDeServicio(404, 'Arquero no encontrado');
    }

    if (email && email !== arquero.email) {
      const emailExiste = await Arquero.findOne({ where: { email } });
      if (emailExiste && emailExiste.id !== arquero.id) {
        throw new ErrorDeServicio(409, 'El email ya está registrado');
      }
    }

    if (dni && dni !== arquero.dni) {
      const dniExiste = await Arquero.findOne({ where: { dni } });
      if (dniExiste && dniExiste.id !== arquero.id) {
        throw new ErrorDeServicio(409, 'El DNI ya está registrado');
      }
    }

    const datosActualizados: DatosArquero = { ...data };

    if (datosActualizados.bio !== undefined) {
      datosActualizados.bio = sanitizeBioHtml(datosActualizados.bio);
    }
    if (email) datosActualizados.email = email;
    if (dni) datosActualizados.dni = dni;
    if (password) {
      datosActualizados.password = await bcrypt.hash(password, 10);
    }

    await arquero.update(datosActualizados);
    return sinDatosSensibles(arquero);
  }

  static async eliminar(id: string | number): Promise<void> {
    const arquero = await Arquero.findByPk(id);
    if (!arquero) {
      throw new ErrorDeServicio(404, 'Arquero no encontrado');
    }

    // Borrarlo dejaria sus participaciones sin arquero y romperia las tablas de
    // la Copa. Con historial se desactiva (isActive = false), que ademas le
    // impide iniciar sesion.
    const participaciones = await Participacion.count({ where: { arqueroId: arquero.id } });
    if (participaciones > 0) {
      throw new ErrorDeServicio(
        409,
        'El arquero tiene participaciones registradas y no se puede eliminar. Desactivalo (isActive = false) para conservar el historial.'
      );
    }

    await arquero.destroy();
  }

  // Datos del usuario logueado (GET /me).
  static async obtenerPerfil(id: number) {
    const arquero = await Arquero.findByPk(id);
    if (!arquero) {
      throw new ErrorDeServicio(404, 'Usuario no encontrado');
    }

    return {
      id: arquero.id,
      nombre: arquero.nombre,
      apellido: arquero.apellido,
      email: arquero.email,
      rol: arquero.rol,
      tipoArco: arquero.tipoArco,
      lateralidad: arquero.lateralidad,
      categoriaGeneral: arquero.categoriaGeneral,
      sexo: arquero.sexo,
      bio: arquero.bio,
      telefono: arquero.telefono,
      direccion: arquero.direccion,
      fechaNacimiento: arquero.fechaNacimiento
    };
  }

  // Edicion del propio perfil (PUT /me): solo los campos permitidos.
  static async actualizarPerfil(id: number, datos: DatosArquero) {
    const arquero = await Arquero.findByPk(id);
    if (!arquero) {
      throw new ErrorDeServicio(404, 'Usuario no encontrado');
    }

    const datosActualizados: DatosArquero = {};
    for (const campo of CAMPOS_EDITABLES_PERFIL) {
      if (datos[campo] !== undefined) {
        datosActualizados[campo] = datos[campo];
      }
    }

    if (datosActualizados.bio !== undefined) {
      datosActualizados.bio = sanitizeBioHtml(datosActualizados.bio);
    }

    await arquero.update(datosActualizados);
    return sinDatosSensibles(arquero);
  }
}
