import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { handleInputErrors } from '../middlewares/validation';
import { authenticate } from '../middlewares/auth';
import { authorize } from '../middlewares/roles';
import { ParticipacionController } from '../controllers/participacionController';
import { CopaController } from '../controllers/copaController';
import { Rol, Sexo, TipoArco } from '../models/Arquero';
import { Medalla } from '../models/Participacion';

const router = Router();

// ==================== RUTAS PÚBLICAS ====================

// Obtener participaciones de un torneo específico
router.get('/torneo/:torneoId',
  param('torneoId').isInt().withMessage('ID de torneo no válido'),
  handleInputErrors,
  ParticipacionController.obtenerParticipacionesPorTorneo
);

// Obtener participaciones de un arquero específico
router.get('/arquero/:arqueroId',
  param('arqueroId').isInt().withMessage('ID de arquero no válido'),
  handleInputErrors,
  ParticipacionController.obtenerParticipacionesPorArquero
);

// Tabla general de la Copa CARPO por año
router.get('/tabla-general/:anio',
  param('anio')
    .isInt({ min: 2000, max: 2100 })
    .withMessage('Año no válido'),
  handleInputErrors,
  CopaController.mostrarTablaGeneral
);

router.get('/tabla-categoria/:anio/:tipoArco',
  param('anio')
    .isInt({ min: 2000, max: 2100 })
    .withMessage('Año no válido'),
  param('tipoArco')
    .isIn(Object.values(TipoArco))
    .withMessage('Tipo de arco no válido'),
  query('sexo')
    .optional()
    .isIn(Object.values(Sexo))
    .withMessage('Sexo no válido'),
  handleInputErrors,
  CopaController.mostrarTablaPorCategoria
);

// ==================== RUTAS PROTEGIDAS (USUARIO LOGUEADO) ====================

// Inscribir arquero (o invitado) a un torneo
router.post('/',
  authenticate,
  body('torneoId')
    .notEmpty().withMessage('El ID del torneo es obligatorio')
    .isInt().withMessage('ID de torneo no válido'),

  body('categoriaEspecificaId')
    .notEmpty().withMessage('La categoría específica es obligatoria')
    .isInt().withMessage('ID de categoría no válido'),

  body('esInvitado')
    .optional()
    .isBoolean().withMessage('esInvitado debe ser un booleano'),

  body('arqueroId')
    .custom((value, { req }) => {
      const esInvitado = req.body.esInvitado === true || req.body.esInvitado === 'true';
      if (esInvitado && value) {
        throw new Error('Un invitado no debe tener arqueroId');
      }
      if (!esInvitado && !value) {
        throw new Error('El ID del arquero es obligatorio');
      }
      return true;
    })
    .bail()
    .if((value) => value !== undefined && value !== null && value !== '')
    .isInt().withMessage('ID de arquero no válido'),

  body('invitadoNombre')
    .if((value, { req }) => req.body.esInvitado === true || req.body.esInvitado === 'true')
    .notEmpty().withMessage('El nombre del invitado es obligatorio')
    .isString()
    .isLength({ max: 100 }).withMessage('El nombre del invitado es demasiado largo'),

  body('invitadoApellido')
    .if((value, { req }) => req.body.esInvitado === true || req.body.esInvitado === 'true')
    .notEmpty().withMessage('El apellido del invitado es obligatorio')
    .isString()
    .isLength({ max: 100 }).withMessage('El apellido del invitado es demasiado largo'),

  body('tipoArco')
    .if((value, { req }) => req.body.esInvitado === true || req.body.esInvitado === 'true')
    .notEmpty().withMessage('El tipo de arco es obligatorio para invitados'),

  body('tipoArco')
    .optional()
    .isString().withMessage('Tipo de arco no válido'),

  body('sexo')
    .if((value, { req }) => req.body.esInvitado === true || req.body.esInvitado === 'true')
    .notEmpty().withMessage('El sexo es obligatorio para invitados'),

  body('sexo')
    .optional()
    .isString().withMessage('Sexo no válido'),

  handleInputErrors,
  ParticipacionController.inscribirArquero
);

// Desinscribir una participación (arquero o invitado) de un torneo
router.delete('/:id',
  authenticate,
  param('id').isInt().withMessage('ID de participación no válido'),
  handleInputErrors,
  ParticipacionController.desinscribirArquero
);

// ==================== RUTAS PROTEGIDAS (SOLO ADMIN) ====================

// Cargar resultados de una participación
router.patch('/:torneoId/resultados',
  authenticate,
  authorize(Rol.ADMIN, Rol.SUPERADMIN),
  param('torneoId').isInt().withMessage('ID de torneo no válido'),
  
  body('puntajeClasificacion')
    .optional()
    .isFloat().withMessage('El puntaje de clasificación debe ser un número'),
  
  body('posicionClasificacion')
    .optional()
    .isInt().withMessage('La posición de clasificación debe ser un número entero'),
  
  body('posicionFinal')
    .optional()
    .isInt().withMessage('La posición final debe ser un número entero'),
  
  body('medalla')
    .optional()
    .isIn(Object.values(Medalla))
    .withMessage('Medalla no válida'),
  
  body('esMejorClasificacion')
    .optional()
    .isBoolean().withMessage('esMejorClasificacion debe ser un booleano'),
  
  body('puntosExtra')
    .optional()
    .isFloat().withMessage('Los puntos extra deben ser un número'),

  handleInputErrors,
  ParticipacionController.cargarResultados
);

export default router;