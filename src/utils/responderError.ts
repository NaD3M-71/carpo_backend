import { Response } from 'express';
import { ErrorDeServicio } from './ErrorDeServicio';

// Traduce un error lanzado por un servicio a la respuesta HTTP.
// Los ErrorDeServicio llevan su propio status; cualquier otro error es un 500
// con un mensaje generico (el detalle solo se loguea).
// `clave` es el nombre del campo del JSON: la API usa { error } en casi todo
// y { message } en recuperar/restablecer contraseña, y se mantiene asi.
export const responderError = (
  res: Response,
  error: unknown,
  contexto: string,
  mensajeGenerico: string,
  clave: 'error' | 'message' = 'error'
): void => {
  if (error instanceof ErrorDeServicio) {
    res.status(error.status).json({ [clave]: error.message });
    return;
  }
  console.error(`${contexto}:`, error);
  res.status(500).json({ [clave]: mensajeGenerico });
};
