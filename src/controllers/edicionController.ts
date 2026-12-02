import { Response } from 'express';
import { AuthRequest } from '../types';
import { EdicionService } from '../services/EdicionService';
import { RegistroService } from '../services/RegistroService';
import { responderError } from '../utils/responderError';

// El usuario siempre existe: las rutas que lo usan pasan por authenticate.
const usuarioDe = (req: AuthRequest) => ({ id: req.user!.id, rol: req.user!.rol });

export class EdicionController {
  static listar = async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      res.status(200).json(await EdicionService.listar());
    } catch (error) {
      responderError(res, error, 'Error al listar ediciones', 'Error al obtener las ediciones');
    }
  };

  static vigente = async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      res.status(200).json({ edicion: await EdicionService.vigente() });
    } catch (error) {
      responderError(res, error, 'Error al obtener la edición vigente', 'Error al obtener la edición vigente');
    }
  };

  static porAnio = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      res.status(200).json({ edicion: await EdicionService.obtenerPorAnio(parseInt(req.params.anio, 10)) });
    } catch (error) {
      responderError(res, error, 'Error al obtener la edición', 'Error al obtener la edición');
    }
  };

  static crear = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const edicion = await EdicionService.crear(req.body, usuarioDe(req));
      res.status(201).json({ message: 'Edición creada exitosamente', edicion });
    } catch (error) {
      responderError(res, error, 'Error al crear la edición', 'Error al crear la edición');
    }
  };

  static actualizar = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const edicion = await EdicionService.actualizar(parseInt(req.params.id, 10), req.body, usuarioDe(req));
      res.status(200).json({ message: 'Edición actualizada exitosamente', edicion });
    } catch (error) {
      responderError(res, error, 'Error al actualizar la edición', 'Error al actualizar la edición');
    }
  };

  static cambiarEstado = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const edicion = await EdicionService.cambiarEstado(parseInt(req.params.id, 10), req.body.estado, usuarioDe(req));
      res.status(200).json({ message: 'Estado de la edición actualizado', edicion });
    } catch (error) {
      responderError(res, error, 'Error al cambiar el estado de la edición', 'Error al cambiar el estado de la edición');
    }
  };

  static registro = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const entidadId = req.query.entidadId ? Number(req.query.entidadId) : undefined;
      res.status(200).json(await RegistroService.listar({ entidad: 'EDICION', entidadId }));
    } catch (error) {
      responderError(res, error, 'Error al obtener el registro de cambios', 'Error al obtener el registro de cambios');
    }
  };
}
