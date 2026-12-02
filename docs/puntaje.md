# Reglas de puntaje de la Copa CARPO

Las reglas son las mismas para todas las ediciones (decidido el 2026-12-01). Solo cambiarían si cambia el reglamento de FATARCO; en ese caso se decide en su momento qué hacer con las ediciones ya cerradas.

## Reglas

| Concepto | Puntos |
| --- | --- |
| Participar | 1 |
| Medalla de oro | +3 |
| Medalla de plata | +2 |
| Medalla de bronce | +1 |
| Mejor clasificación del torneo | +1 |
| Puntos extra (ajuste manual del admin) | suma al total, no a la base |

`puntosBase` es participar + medalla + mejor clasificación. `puntosTotal` es `puntosBase` + `puntosExtra`. Los invitados no suman a las tablas de la Copa.

## Dónde están en el código

- `src/services/reglasPuntaje.ts`: la constante `REGLAS_PUNTAJE`. Es el único lugar con números de puntaje.
- `CopaService.calcularPuntos` (`src/services/CopaService.ts`): función pura que aplica las reglas. La usa `ParticipacionService.cargarResultados`.
- `tests/unit/copaService.test.ts`: fija las reglas. Si alguien cambia un valor, el test falla a propósito.

## Los puntos guardados no se recalculan

Cada participación guarda `puntosBase` y `puntosTotal` cuando se cargan los resultados. Las ediciones cerradas conservan esos valores aunque las reglas cambien en el futuro. Migrar una edición no recalcula nada.

## Verificar los puntos guardados

```
npm run verificar:puntos
```

Es de solo lectura. Recalcula cada participación con las reglas vigentes y la compara con lo guardado. Informa cuántas coinciden, cuáles no tienen resultados cargados (puntos en 0) y cuáles difieren, y termina con código 1 si hay diferencias. Correrlo contra la base indicada en `DB_NAME` del `.env`.

Una diferencia no implica un error del script: puede ser un ajuste histórico hecho a mano. Se revisa caso por caso antes de migrar la edición 2026.
