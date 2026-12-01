import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { Op } from 'sequelize';
import { Arquero } from '../models/Arquero';
import { generateToken } from '../utils/jwt';
import { sendResetPasswordMail } from '../utils/sendResetPasswordMail';
import { ErrorDeServicio } from '../utils/ErrorDeServicio';

export class AuthService {
  // Valida credenciales y devuelve el JWT junto con los datos publicos del usuario.
  static async login(email: string, password: string) {
    const arquero = await Arquero.findOne({ where: { email } });

    if (!arquero) {
      throw new ErrorDeServicio(401, 'Credenciales inválidas');
    }

    if (!arquero.isActive) {
      throw new ErrorDeServicio(403, 'Cuenta desactivada. Contacta al administrador');
    }

    const passwordValida = await bcrypt.compare(password, arquero.password);
    if (!passwordValida) {
      throw new ErrorDeServicio(401, 'Credenciales inválidas');
    }

    const token = generateToken({
      id: arquero.id,
      email: arquero.email,
      rol: arquero.rol
    });

    return {
      token,
      usuario: {
        id: arquero.id,
        nombre: arquero.nombre,
        email: arquero.email,
        rol: arquero.rol
      }
    };
  }

  // Genera y guarda el token de recuperacion y manda el mail. Si el email no
  // existe, o si el mail falla, no lanza nada: el controlador responde igual
  // para no revelar que emails estan registrados.
  static async solicitarRecuperacion(email: string): Promise<void> {
    const arquero = await Arquero.findOne({ where: { email } });
    if (!arquero) return;

    const resetToken = crypto.randomBytes(32).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    const tokenExpiration = new Date(Date.now() + 1000 * 60 * 60); // 1 hora

    arquero.token = hashedToken;
    arquero.tokenExpiration = tokenExpiration;
    await arquero.save();

    const resetLink = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

    try {
      await sendResetPasswordMail({ to: arquero.email, resetLink });
    } catch (mailError) {
      console.error('Error enviando mail:', mailError);
      arquero.token = null;
      arquero.tokenExpiration = null;
      await arquero.save();
    }
  }

  // Cambia la contraseña si el token es valido y no expiro.
  static async restablecerPassword(token: string, newPassword: string): Promise<void> {
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const arquero = await Arquero.findOne({
      where: {
        token: hashedToken,
        tokenExpiration: { [Op.gt]: new Date() }
      }
    });

    if (!arquero) {
      throw new ErrorDeServicio(400, 'Token inválsido o expirado');
    }

    arquero.password = await bcrypt.hash(newPassword, 10);
    arquero.token = null;
    arquero.tokenExpiration = null;
    await arquero.save();
  }
}
