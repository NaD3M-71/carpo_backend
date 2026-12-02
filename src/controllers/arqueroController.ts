import { Request, Response } from 'express';
import { ArqueroService } from '../services/ArqueroService';
import { AuthRequest } from '../types';
import { responderError } from '../utils/responderError';

export class ArqueroController {
  static registrarArquero = async (req: Request, res: Response): Promise<void> => {
    try {
      const arquero = await ArqueroService.registrar(req.body);
      res.status(201).json({ message: 'Arquero registrado exitosamente', arquero });
    } catch (error) {
      responderError(res, error, 'Error al registrar arquero', 'Error al registrar el arquero');
    }
  };

  static getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
      const search = ((req.query.search as string) || '').trim();
      res.status(200).json(await ArqueroService.listar(page, search));
    } catch (error) {
      responderError(res, error, 'Error al obtener arqueros', 'Error al obtener los arqueros');
    }
  };

  static getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const arquero = await ArqueroService.obtenerPublico(req.params.id);
      res.status(200).json({ arquero });
    } catch (error) {
      responderError(res, error, 'Error al obtener arquero', 'Error al obtener el arquero');
    }
  };

  // Solo ADMIN/SUPERADMIN (botón "Ver información completa" en el frontend)
  static getByIdCompleto = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const arquero = await ArqueroService.obtenerCompleto(req.params.id);
      res.status(200).json({ arquero });
    } catch (error) {
      responderError(res, error, 'Error al obtener el detalle completo del arquero', 'Error al obtener el arquero');
    }
  };

  static updateArquero = async (req: Request, res: Response): Promise<void> => {
    try {
      const arquero = await ArqueroService.actualizar(req.params.id, req.body);
      res.status(200).json({ message: 'Arquero actualizado exitosamente', arquero });
    } catch (error) {
      responderError(res, error, 'Error al actualizar arquero', 'Error al actualizar el arquero');
    }
  };

  static deleteArquero = async (req: Request, res: Response): Promise<void> => {
    try {
      await ArqueroService.eliminar(req.params.id);
      res.status(200).json({ message: 'Arquero eliminado exitosamente' });
    } catch (error) {
      responderError(res, error, 'Error al eliminar arquero', 'Error al eliminar el arquero');
    }
  };

  // Edición del propio perfil (usuario autenticado)
  static updateMe = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'No autenticado' });
        return;
      }
      const arquero = await ArqueroService.actualizarPerfil(req.user.id, req.body);
      res.status(200).json({ message: 'Perfil actualizado exitosamente', arquero });
    } catch (error) {
      responderError(res, error, 'Error al actualizar el perfil', 'Error al actualizar el perfil');
    }
  };
}
