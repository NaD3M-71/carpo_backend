import { Medalla } from '../models/Participacion';

// Reglas de puntaje de la Copa CARPO. Son las mismas para todas las ediciones:
// solo cambiarian si cambia el reglamento de FATARCO (ver docs/puntaje.md).
// Es el unico lugar con numeros de puntaje: el calculo no tiene valores sueltos.
export const REGLAS_PUNTAJE = {
  // Todo arquero que participa suma esto.
  porParticipar: 1,
  // Se suma a lo anterior segun la medalla obtenida.
  porMedalla: {
    [Medalla.ORO]: 3,
    [Medalla.PLATA]: 2,
    [Medalla.BRONCE]: 1
  } as Record<Medalla, number>,
  // Se suma si tuvo la mejor clasificacion del torneo.
  porMejorClasificacion: 1
} as const;
