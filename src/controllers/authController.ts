import { Request, Response } from 'express';
import { AuthService } from '../services/AuthService';
import { ArqueroService } from '../services/ArqueroService';
import { AuthRequest } from '../types';
import { responderError } from '../utils/responderError';

const OPCIONES_COOKIE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const
};

const MENSAJE_RECUPERACION = (email: string) =>
  `Si el email "${email}" existe, recibiras las instrucciones por ese medio para recuperar tu contraseña`;

export class AuthController {
  static login = async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body;
      const { token, usuario } = await AuthService.login(email, password);

      res.cookie('token', token, {
        ...OPCIONES_COOKIE,
        maxAge: 1000 * 60 * 60 * 24 * 3 // 3 días
      });

      res.status(200).json({ message: 'Login exitoso', usuario });
    } catch (error) {
      responderError(res, error, 'Error en login', 'Error al iniciar sesión');
    }
  };

  static logout = async (_req: Request, res: Response): Promise<void> => {
    res.clearCookie('token', OPCIONES_COOKIE);
    res.status(200).json({ message: 'Logout exitoso' });
  };

  // Usuario autenticado
  static me = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'No autenticado' });
        return;
      }
      const perfil = await ArqueroService.obtenerPerfil(req.user.id);
      res.status(200).json(perfil);
    } catch (error) {
      responderError(res, error, 'Error en /me', 'Error al obtener usuario');
    }
  };

  static recuperarPassword = async (req: Request, res: Response): Promise<void> => {
    try {
      const { email } = req.body as { email?: string };
      if (!email) {
        res.status(400).json({ message: 'Email requerido' });
        return;
      }

      await AuthService.solicitarRecuperacion(email);
      res.status(200).json({ message: MENSAJE_RECUPERACION(email) });
    } catch (error) {
      responderError(res, error, 'Error en recuperar password', 'Error interno del servidor', 'message');
    }
  };

  static restablecerPassword = async (req: Request, res: Response): Promise<void> => {
    try {
      const { token } = req.params as { token?: string };
      const { newPassword } = req.body as { newPassword?: string };
      if (!token || !newPassword) {
        res.status(400).json({ message: 'Token y nueva contraseña son requeridos' });
        return;
      }

      await AuthService.restablecerPassword(token, newPassword);
      res.status(200).json({ message: 'Contraseña restablecida exitosamente' });
    } catch (error) {
      responderError(res, error, 'Error en restablecer password', 'Error interno del servidor', 'message');
    }
  };
}
