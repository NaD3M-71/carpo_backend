# Migración de una edición de la Copa

Asigna los torneos de un año a su edición (`ediciones`), creando la Copa y la edición si no existen. Sirve para 2026 y para cualquier año: el año es un argumento, no una constante del código.

Código: `src/services/MigracionEdicionService.ts`. Comando: `npx ts-node src/scripts/migrarEdicion.ts` (se llama directo con `npx ts-node` y no con `npm run`: en PowerShell npm puede quedarse con las banderas `--...` y no pasarlas al script).

## Qué hace

1. Toma todos los torneos con `anio` igual al año pedido que todavía no tienen edición (antes de las ediciones no hubo torneos fuera de la Copa).
2. Crea la Copa "Copa CARPO" y la edición del año (estado `FINALIZADA`) si no existen.
3. Asigna `edicionId` a esos torneos.
4. Compara, antes y después, la cantidad de torneos, de participaciones y los puntos totales por arquero. Si algo no coincide exacto, deshace todo.

Todo ocurre en una transacción. No toca `esCopaCARPO`, `anio` ni ninguna participación, y no recalcula puntos. Si un torneo de ese año ya está asignado a otra edición, se corta sin cambiar nada.

Es idempotente: correrlo de nuevo no duplica ni cambia nada.

## Antes de aplicar sobre datos reales

1. Respaldo y restauración verificada (`docs/respaldo.md`).
2. `npm run verificar:puntos` sin diferencias (`docs/puntaje.md`).
3. Cerrar los torneos del año si el año ya terminó: la edición queda `FINALIZADA` y el comando avisa si hay torneos todavía abiertos.
4. `npx ts-node src/scripts/migrarEdicion.ts 2026`: sin `--aplicar` solo simula, muestra qué haría y no escribe nada.

## Aplicar

```
npx ts-node src/scripts/migrarEdicion.ts 2026 --aplicar
```

## Plan de reversa

Opción 1, deshacer solo esta migración:

```
npx ts-node src/scripts/migrarEdicion.ts 2026 --revertir --aplicar
```

Los torneos vuelven a quedar sin edición, se borra la edición y, si no le quedan ediciones, la Copa. Las participaciones y los puntos no se tocan.

Opción 2, ante cualquier problema mayor: restaurar el respaldo (`docs/respaldo.md`, paso 3).

## Estado de la edición al migrar

Mientras la final de 2026 no se haya jugado, migrá 2026 con `--estado=EN_CURSO` (abierta). Cuando se juegue, se cierra desde la pantalla de ediciones. Si se migra cerrada, para seguir cargando torneos hay que reabrirla (SUPERADMIN) y recién entonces se puede crear la 2027, porque solo puede haber una edición abierta.
