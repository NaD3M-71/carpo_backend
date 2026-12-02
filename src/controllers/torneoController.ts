import { Request, Response } from 'express';
import { TorneoService } from '../services/TorneoService';
import { responderError } from '../utils/responderError';

export class TorneoController {
  static crearTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      const torneo = await TorneoService.crear(req.body);
      res.status(201).json({ message: 'Torneo creado exitosamente', torneo });
    } catch (error) {
      responderError(res, error, 'Error al crear torneo', 'Error al crear el torneo');
    }
  };

  static getAllTorneos = async (_req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await TorneoService.listarActivos());
    } catch (error) {
      responderError(res, error, 'Error al obtener torneos', 'Error al obtener los torneos');
    }
  };

  static getTorneoById = async (req: Request, res: Response): Promise<void> => {
    try {
      const torneo = await TorneoService.obtener(req.params.id);
      res.status(200).json({ torneo });
    } catch (error) {
      responderError(res, error, 'Error al obtener torneo', 'Error al obtener el torneo');
    }
  };

  static getTorneosByAnio = async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await TorneoService.listarPorAnio(parseInt(req.params.anio, 10)));
    } catch (error) {
      responderError(res, error, 'Error al obtener torneos por año', 'Error al obtener los torneos');
    }
  };

  static getTorneosCopaCARPO = async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await TorneoService.listarCopaCarpoPorAnio(parseInt(req.params.anio, 10)));
    } catch (error) {
      responderError(res, error, 'Error al obtener torneos Copa CARPO', 'Error al obtener los torneos de la Copa CARPO');
    }
  };

  static updateTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      const torneo = await TorneoService.actualizar(req.params.id, req.body);
      res.status(200).json({ message: 'Torneo actualizado exitosamente', torneo });
    } catch (error) {
      responderError(res, error, 'Error al actualizar torneo', 'Error al actualizar el torneo');
    }
  };

  static deleteTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      await TorneoService.eliminar(req.params.id);
      res.status(200).json({ message: 'Torneo eliminado exitosamente' });
    } catch (error) {
      responderError(res, error, 'Error al eliminar torneo', 'Error al eliminar el torneo');
    }
  };

  static getCategoriasEspecificasTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      const categoriasEspecificas = await TorneoService.categoriasPorModalidad(req.params.modalidad);
      res.status(200).json({ categoriasEspecificas });
    } catch (error) {
      responderError(res, error, 'Error al obtener categorías específicas', 'Error al obtener las categorías específicas');
    }
  };
}
