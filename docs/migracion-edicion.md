# Migración de una edición de la Copa

Asigna los torneos de la Copa CARPO de un año a su edición (`ediciones`), creando la Copa y la edición si no existen. Sirve para 2026 y para cualquier año: el año es un argumento, no una constante del código.

Código: `src/services/MigracionEdicionService.ts`. Comando: `npm run migrar:edicion`.

## Qué hace

1. Toma los torneos con `esCopaCARPO = true` y `anio` igual al año pedido que todavía no tienen edición.
2. Crea la Copa "Copa CARPO" y la edición del año (estado `FINALIZADA`) si no existen.
3. Asigna `edicionId` a esos torneos.
4. Compara, antes y después, la cantidad de torneos, de participaciones y los puntos totales por arquero. Si algo no coincide exacto, deshace todo.

Todo ocurre en una transacción. No toca `esCopaCARPO`, `anio` ni ninguna participación, y no recalcula puntos. Si un torneo de la Copa de ese año ya está asignado a otra edición, se corta sin cambiar nada.

Es idempotente: correrlo de nuevo no duplica ni cambia nada.

## Antes de aplicar sobre datos reales

1. Respaldo y restauración verificada (`docs/respaldo.md`).
2. `npm run verificar:puntos` sin diferencias (`docs/puntaje.md`).
3. Cerrar los torneos del año si el año ya terminó: la edición queda `FINALIZADA` y el comando avisa si hay torneos todavía abiertos.
4. `npm run migrar:edicion -- 2026 --simular`: muestra qué haría y no escribe nada.

## Aplicar

```
npm run migrar:edicion -- 2026
```

## Plan de reversa

Opción 1, deshacer solo esta migración:

```
npm run migrar:edicion -- 2026 --revertir
```

Los torneos vuelven a quedar sin edición, se borra la edición y, si no le quedan ediciones, la Copa. Las participaciones y los puntos no se tocan.

Opción 2, ante cualquier problema mayor: restaurar el respaldo (`docs/respaldo.md`, paso 3).

## Qué falta

El estado `FINALIZADA` todavía no bloquea cambios por sí solo: ese bloqueo (solo lectura) es del bloque de estados de la edición. Hasta entonces, la edición 2026 queda marcada como finalizada, pero la API no impide editar sus torneos.
