import { Request, Response } from 'express';
import { AuthRequest } from '../types';
import { ParticipacionService } from '../services/ParticipacionService';
import { responderError } from '../utils/responderError';

export class ParticipacionController {

  // Inscribir arquero (o invitado) a un torneo
  static inscribirArquero = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'No autenticado' });
        return;
      }
      const participacion = await ParticipacionService.inscribir(req.body, req.user);
      res.status(201).json({ message: 'Inscripción exitosa', participacion });
    } catch (error) {
      responderError(res, error, 'Error al inscribir arquero', 'Error al inscribir el arquero');
    }
  };

  // Desinscribir una participación (arquero real o invitado) de un torneo
  static desinscribirArquero = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'No autenticado' });
        return;
      }
      await ParticipacionService.desinscribir(req.params.id, req.user);
      res.status(200).json({ message: 'Desinscripción exitosa' });
    } catch (error) {
      responderError(res, error, 'Error al desinscribir arquero', 'Error al desinscribir el arquero');
    }
  };

  static obtenerParticipacionesPorTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await ParticipacionService.listarPorTorneo(req.params.torneoId));
    } catch (error) {
      responderError(res, error, 'Error al obtener participaciones', 'Error al obtener las participaciones');
    }
  };

  static obtenerParticipacionesPorArquero = async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await ParticipacionService.listarPorArquero(req.params.arqueroId));
    } catch (error) {
      responderError(res, error, 'Error al obtener participaciones del arquero', 'Error al obtener las participaciones');
    }
  };

  // Cargar resultados del torneo (solo admins)
  static cargarResultados = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { puntajes } = req.body;
      if (!Array.isArray(puntajes) || puntajes.length === 0) {
        res.status(400).json({ error: 'Se requiere un array de puntajes' });
        return;
      }

      const resultados = await ParticipacionService.cargarResultados(req.params.torneoId, puntajes);
      res.status(200).json({ message: 'Resultados cargados exitosamente', resultados });
    } catch (error) {
      responderError(res, error, 'Error al cargar resultados', 'Error al cargar los resultados');
    }
  };
}
