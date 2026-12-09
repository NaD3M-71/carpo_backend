import { Request, Response } from 'express';
import { Participacion, Medalla } from '../models/Participacion';
import { Arquero, TipoArco } from '../models/Arquero';
import { Torneo, EstadoTorneo } from '../models/Torneo';
import { CategoriaModalidad } from '../models/CategoriaModalidad';
import { AuthRequest } from '../types';

export class ParticipacionController {

  // Inscribir arquero (o invitado) a un torneo
  static inscribirArquero = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const {
        torneoId,
        arqueroId,
        categoriaEspecificaId,
        tipoArco,
        sexo,
        esInvitado,
        invitadoNombre,
        invitadoApellido
      } = req.body;

      const invitado = !!esInvitado;

      // Validar que el torneo existe
      const torneo = await Torneo.findByPk(torneoId);
      if (!torneo) {
        res.status(404).json({ error: 'Torneo no encontrado' });
        return;
      }

      // Validar que el torneo no esté cerrado o cancelado
      if (torneo.estado === EstadoTorneo.CERRADO ) {
        res.status(400).json({ error: 'Las inscripciones de este torneo están cerradas' });
        return;
      }

      // Validar que la categoría existe
      const categoria = await CategoriaModalidad.findByPk(categoriaEspecificaId);
      if (!categoria) {
        res.status(404).json({ error: 'Categoría no encontrada' });
        return;
      }

      // Validar que la categoría corresponde a la modalidad del torneo
      if (categoria.modalidad !== torneo.modalidad) {
        res.status(400).json({
          error: `La categoría no corresponde a la modalidad del torneo (${torneo.modalidad})`
        });
        return;
      }

      // Invitado: no tiene fila en `arqueros`, se guarda el nombre directo en la participación.
      // No se chequea duplicado: un invitado no tiene identidad estable entre inscripciones.
      if (invitado) {
        const participacion = await Participacion.create({
          arqueroId: null,
          torneoId,
          categoriaEspecificaId,
          esInvitado: true,
          invitadoNombre,
          invitadoApellido,
          tipoArco,
          sexo
        });

        res.status(201).json({
          message: 'Inscripción exitosa',
          participacion
        });
        return;
      }

      // Validar que el arquero existe
      const arquero = await Arquero.findByPk(arqueroId);
      if (!arquero) {
        res.status(404).json({ error: 'Arquero no encontrado' });
        return;
      }

      // Verificar si ya está inscrito
      const yaInscrito = await Participacion.findOne({
        where: { arqueroId, torneoId }
      });

      if (yaInscrito) {
        res.status(409).json({ error: 'El arquero ya está inscrito en este torneo' });
        return;
      }

      // Crear la participación
      const participacion = await Participacion.create({
        arqueroId,
        torneoId,
        categoriaEspecificaId,
        tipoArco: tipoArco || arquero.tipoArco, // Usa el del arquero si no se especifica
        sexo: sexo || arquero.sexo // Usa el del arquero si no se especifica
      });

      res.status(201).json({
        message: 'Inscripción exitosa',
        participacion
      });

    } catch (error) {
      console.error('Error al inscribir arquero:', error);
      res.status(500).json({ error: 'Error al inscribir el arquero' });
    }
  };

  // Desinscribir una participación (arquero real o invitado) de un torneo
  static desinscribirArquero = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      // TODO: solo pueden desinscribir los admins en caso que de que el arquero no haya asistido

      const participacion = await Participacion.findByPk(id);

      if (!participacion) {
        res.status(404).json({ error: 'Participación no encontrada' });
        return;
      }

      // Eliminar la participación
      await participacion.destroy();

      res.status(200).json({
        message: 'Desinscripción exitosa'
      });

    } catch (error) {
      console.error('Error al desinscribir arquero:', error);
      res.status(500).json({ error: 'Error al desinscribir el arquero' });
    }
  };

  // Obtener todas las participaciones de un torneo
  static obtenerParticipacionesPorTorneo = async (req: Request, res: Response): Promise<void> => {
    try {
      const { torneoId } = req.params;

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

      res.status(200).json({
        total: participaciones.length,
        participaciones
      });

    } catch (error) {
      console.error('Error al obtener participaciones:', error);
      res.status(500).json({ error: 'Error al obtener las participaciones' });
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
      const torneoId = req.params.torneoId;

      const resultados = [];
      
      for (const puntaje of puntajes) {
        const { 
          id,
          puntajeClasificacion, 
          posicionClasificacion, 
          posicionFinal, 
          medalla,
          esMejorClasificacion,
          puntosExtra 
        } = puntaje;

        const participacion = await Participacion.findByPk(id);
  
        if (!participacion) {
          res.status(404).json({ error: 'Participación no encontrada' });
          continue;
        }
  
        // Actualizar los datos de resultados
        await participacion.update({
          puntajeClasificacion: puntajeClasificacion ?? participacion.puntajeClasificacion,
          posicionClasificacion: posicionClasificacion ?? participacion.posicionClasificacion,
          posicionFinal: posicionFinal ?? participacion.posicionFinal,
          medalla: medalla ?? participacion.medalla,
          esMejorClasificacion: esMejorClasificacion ?? participacion.esMejorClasificacion,
          puntosExtra: puntosExtra ?? participacion.puntosExtra
        });
  
        // Calcular puntos automáticamente
        await ParticipacionController.calcularPuntosCopa(participacion);
      }
      // const { participacionId } = req.params;


      res.status(200).json({
        message: 'Resultados cargados exitosamente',
        resultados
      });

    } catch (error) {
      console.error('Error al cargar resultados:', error);
      res.status(500).json({ error: 'Error al cargar los resultados' });
    }
  };

  // Calcular puntos de la Copa CARPO automáticamente
  static calcularPuntosCopa = async (participacion: Participacion): Promise<void> => {
    let puntosBase = 1; // 1 punto por participar

    // Sumar puntos por medalla
    if (participacion.medalla === Medalla.ORO) {
      puntosBase += 3;
    } else if (participacion.medalla === Medalla.PLATA) {
      puntosBase += 2;
    } else if (participacion.medalla === Medalla.BRONCE) {
      puntosBase += 1;
    }

    // Sumar punto extra por mejor clasificación
    if (participacion.esMejorClasificacion) {
      puntosBase += 1;
    }

    // Calcular puntos totales (base + extra manual del admin)
    const puntosTotal = puntosBase + (participacion.puntosExtra || 0);

    // Actualizar en la BD
    await participacion.update({
      puntosBase,
      puntosTotal
    });
  };

  // Obtener participaciones de un arquero
  static obtenerParticipacionesPorArquero = async (req: Request, res: Response): Promise<void> => {
    try {
      const { arqueroId } = req.params;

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

      res.status(200).json({
        total: participaciones.length,
        participaciones
      });

    } catch (error) {
      console.error('Error al obtener participaciones del arquero:', error);
      res.status(500).json({ error: 'Error al obtener las participaciones' });
    }
  };
  
  static mostrarTablaGeneral = async (req: Request, res: Response): Promise<void> => {
    try {
      const { anio } = req.params; // Para filtrar por año

      // Obtener todas las participaciones de torneos Copa CARPO del año
      // (los invitados no suman a la Copa anual, quedan afuera de esta tabla)
      const participaciones = await Participacion.findAll({
        where: { esInvitado: false },
        include: [
          {
            model: Torneo,
            where: {
              esCopaCARPO: true,
              anio: parseInt(anio)
            },
            attributes: ['id', 'nombre']
          },
          {
            model: Arquero,
            required: true, // excluye participaciones sin arquero (invitados): no suman a la Copa
            attributes: ['id', 'nombre', 'apellido', 'sexo']
          }
        ],
        attributes: ['arqueroId', 'puntosTotal', 'tipoArco']
      });

      // Agrupar por arquero y sumar puntos
      const tablaAgrupada: any = {};

      participaciones.forEach((p: any) => {
        const arqueroId = p.arqueroId;

        if (!tablaAgrupada[arqueroId]) {
          tablaAgrupada[arqueroId] = {
            arqueroId: arqueroId,
            arquero: `${p.arquero.nombre} ${p.arquero.apellido}`,
            sexo: p.arquero.sexo,
            puntosTotal: 0,
            torneosParticipados: 0,
            // Arcos con los que tiro en la temporada (segun cada participacion, no el perfil)
            arcos: []
          };
        }

        tablaAgrupada[arqueroId].puntosTotal += p.puntosTotal;
        tablaAgrupada[arqueroId].torneosParticipados += 1;
        if (!tablaAgrupada[arqueroId].arcos.includes(p.tipoArco)) {
          tablaAgrupada[arqueroId].arcos.push(p.tipoArco);
        }
      });

      // Convertir a array y ordenar por puntos (descendente)
      const tablaGeneral = Object.values(tablaAgrupada)
        .sort((a: any, b: any) => b.puntosTotal - a.puntosTotal)
        .map((arquero: any, index: number) => ({
          posicion: index + 1,
          ...arquero
        }));

      res.status(200).json({
        anio: parseInt(anio),
        total: tablaGeneral.length,
        tablaGeneral
      });

    } catch (error) {
      console.error('Error al obtener la tabla general:', error);
      res.status(500).json({ error: 'Error al obtener la tabla general' });
    }
  };

  static mostrarTablaPorCategoria = async (req: Request, res: Response): Promise<void> => {
    try {
      const { anio, tipoArco } = req.params;
      const { sexo } = req.query; // Filtro opcional por query param

      // Construir el where dinámico
      // (los invitados no suman a la Copa anual, quedan afuera de esta tabla)
      const whereParticipacion: any = { tipoArco, esInvitado: false };
      if (sexo) {
        whereParticipacion.sexo = sexo;
      }

      // Obtener todas las participaciones filtradas
      const participaciones = await Participacion.findAll({
        where: whereParticipacion,
        include: [
          {
            model: Torneo,
            where: { 
              esCopaCARPO: true,
              anio: parseInt(anio)
            },
            attributes: ['id', 'nombre']
          },
          {
            model: Arquero,
            required: true, // excluye participaciones sin arquero (invitados): no suman a la Copa
            attributes: ['id', 'nombre', 'apellido', 'sexo']
          },
          {
            model: CategoriaModalidad,
            as: 'categoriaEspecifica',
            attributes: ['categoriaGeneral']
          }
        ],
        attributes: ['arqueroId', 'puntosTotal', 'sexo']
      });

      // Separar por categoría general (SENIOR y ESCUELA)
      const tablasSeparadas: any = {
        SENIOR: {},
        ESCUELA: {}
      };

      participaciones.forEach((p: any) => {
        const categoriaGeneral = p.categoriaEspecifica.categoriaGeneral;
        const arqueroId = p.arqueroId;

        if (!tablasSeparadas[categoriaGeneral][arqueroId]) {
          tablasSeparadas[categoriaGeneral][arqueroId] = {
            arqueroId: arqueroId,
            arquero: `${p.arquero.nombre} ${p.arquero.apellido}`,
            sexo: p.sexo ?? p.arquero.sexo,
            puntosTotal: 0,
            torneosParticipados: 0
          };
        }

        tablasSeparadas[categoriaGeneral][arqueroId].puntosTotal += p.puntosTotal;
        tablasSeparadas[categoriaGeneral][arqueroId].torneosParticipados += 1;
      });

      // Convertir a arrays y ordenar
      const tablaSenior = Object.values(tablasSeparadas.SENIOR)
        .sort((a: any, b: any) => b.puntosTotal - a.puntosTotal)
        .map((arquero: any, index: number) => ({
          posicion: index + 1,
          ...arquero
        }));

      const tablaEscuela = Object.values(tablasSeparadas.ESCUELA)
        .sort((a: any, b: any) => b.puntosTotal - a.puntosTotal)
        .map((arquero: any, index: number) => ({
          posicion: index + 1,
          ...arquero
        }));

      res.status(200).json({
        anio: parseInt(anio),
        tipoArco,
        filtroSexo: sexo || 'Todos',
        senior: {
          total: tablaSenior.length,
          ranking: tablaSenior
        },
        escuela: {
          total: tablaEscuela.length,
          ranking: tablaEscuela
        }
      });

    } catch (error) {
      console.error('Error al obtener tabla por categoría:', error);
      res.status(500).json({ error: 'Error al obtener la tabla por categoría' });
    }
  };

}


// TODO 
// testear el patch
// testear la carga de resultados
// testear las participaciones por torneo
// testear las participaciones por arquero
// testear el calculo de puntos de la copa carpo
