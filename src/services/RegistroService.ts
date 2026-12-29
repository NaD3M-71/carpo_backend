import { Transaction } from 'sequelize';
import { RegistroCambio } from '../models/RegistroCambio';

export interface DatosRegistro {
  usuarioId: number | null;
  accion: string;
  entidad: string;
  entidadId: number;
  anterior?: Record<string, unknown> | null;
  nuevo?: Record<string, unknown> | null;
}

export class RegistroService {
  static async registrar(datos: DatosRegistro, transaction?: Transaction): Promise<void> {
    await RegistroCambio.create(
      {
        usuarioId: datos.usuarioId,
        accion: datos.accion,
        entidad: datos.entidad,
        entidadId: datos.entidadId,
        valorAnterior: datos.anterior ?? null,
        valorNuevo: datos.nuevo ?? null
      } as any,
      { transaction }
    );
  }

  // Los mas recientes primero. Sin filtros devuelve los ultimos 200 registros.
  static async listar(filtros: { entidad?: string; entidadId?: number } = {}) {
    const where: Record<string, unknown> = {};
    if (filtros.entidad) where.entidad = filtros.entidad;
    if (filtros.entidadId) where.entidadId = filtros.entidadId;

    const registros = await RegistroCambio.findAll({
      where,
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: 200
    });
    return { total: registros.length, registros };
  }
}
