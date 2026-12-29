import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { handleInputErrors } from '../middlewares/validation';
import { authenticate } from '../middlewares/auth';
import { authorize } from '../middlewares/roles';
import { Rol } from '../models/Arquero';
import { EstadoEdicion } from '../models/Edicion';
import { EdicionController } from '../controllers/edicionController';

const router = Router();

const anioValido = (campo: string) =>
  param(campo).isInt({ min: 2000, max: 2100 }).withMessage('Año no válido');

// Validaciones de la configuracion de una edicion (alta y edicion).
const configuracion = [
  body('nombre').optional().isString().isLength({ min: 1, max: 150 }).withMessage('El nombre no es válido (máximo 150 caracteres)'),
  body('valorInscripcion').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('El valor de inscripción no es válido')
];

// READ (publico)
router.get('/', EdicionController.listar);
router.get('/vigente', EdicionController.vigente);
router.get('/anio/:anio', anioValido('anio'), handleInputErrors, EdicionController.porAnio);

// Registro de cambios de las ediciones (solo SUPERADMIN)
router.get('/registro',
  authenticate,
  authorize(Rol.SUPERADMIN),
  query('entidadId').optional().isInt().withMessage('entidadId no válido'),
  handleInputErrors,
  EdicionController.registro
);

// CREATE: la edicion nace abierta (EN_CURSO), clonando la anterior
router.post('/',
  authenticate,
  authorize(Rol.ADMIN, Rol.SUPERADMIN),
  body('anio').isInt({ min: 2000, max: 2100 }).withMessage('Año no válido'),
  body('clonarDeAnio').optional().isInt({ min: 2000, max: 2100 }).withMessage('Año a clonar no válido'),
  ...configuracion,
  handleInputErrors,
  EdicionController.crear
);

// UPDATE
router.put('/:id',
  authenticate,
  authorize(Rol.ADMIN, Rol.SUPERADMIN),
  param('id').isInt().withMessage('ID no válido'),
  ...configuracion,
  handleInputErrors,
  EdicionController.actualizar
);

// Cambio de estado (reabrir una edicion cerrada lo valida el servicio: solo SUPERADMIN)
router.patch('/:id/estado',
  authenticate,
  authorize(Rol.ADMIN, Rol.SUPERADMIN),
  param('id').isInt().withMessage('ID no válido'),
  body('estado').isIn(Object.values(EstadoEdicion)).withMessage('Estado no válido'),
  handleInputErrors,
  EdicionController.cambiarEstado
);

export default router;
