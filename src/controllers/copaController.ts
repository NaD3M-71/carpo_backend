import { Request, Response } from 'express';
import { CopaService } from '../services/CopaService';
import { responderError } from '../utils/responderError';

export class CopaController {
  static mostrarTablaGeneral = async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await CopaService.tablaGeneral(parseInt(req.params.anio, 10)));
    } catch (error) {
      responderError(res, error, 'Error al obtener la tabla general', 'Error al obtener la tabla general');
    }
  };

  static mostrarTablaPorCategoria = async (req: Request, res: Response): Promise<void> => {
    try {
      const { anio, tipoArco } = req.params;
      const sexo = req.query.sexo as string | undefined;
      res.status(200).json(await CopaService.tablaPorCategoria(parseInt(anio, 10), tipoArco, sexo));
    } catch (error) {
      responderError(res, error, 'Error al obtener tabla por categoría', 'Error al obtener la tabla por categoría');
    }
  };
}
