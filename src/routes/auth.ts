import { Router } from 'express';
import { body, param } from 'express-validator';
import { handleInputErrors } from '../middlewares/validation';
import { authenticate } from '../middlewares/auth';
import { AuthController } from '../controllers/authController';

// Se monta en /api/arqueros (mismas URLs de siempre) antes del router de
// arqueros, para que /me no lo capture /:id.
const router = Router();

router.post('/login',
  body('email')
    .notEmpty().withMessage('El email es obligatorio')
    .isEmail().withMessage('Email no válido'),
  body('password')
    .notEmpty().withMessage('La contraseña es obligatoria'),
  handleInputErrors,
  AuthController.login
);

router.post('/logout', AuthController.logout);

// identificar al usuario logueado
router.get('/me', authenticate, AuthController.me);

router.post('/recuperar-password',
  body('email')
    .notEmpty().withMessage('El email es obligatorio')
    .isEmail().withMessage('Email no válido'),
  handleInputErrors,
  AuthController.recuperarPassword
);

router.post('/restablecer-password/:token',
  param('token')
    .notEmpty().withMessage('El token es obligatorio'),
  body('newPassword')
    .notEmpty().withMessage('La nueva contraseña es obligatoria')
    .isLength({ min: 6 }).withMessage('La nueva contraseña debe tener al menos 6 caracteres'),
  handleInputErrors,
  AuthController.restablecerPassword
);

export default router;
