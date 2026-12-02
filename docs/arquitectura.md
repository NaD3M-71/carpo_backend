# Arquitectura del backend

El backend se organiza en capas. Cada pedido HTTP las atraviesa de arriba hacia abajo y ninguna capa conoce a las que tiene encima.

```
routes  ->  controllers  ->  services  ->  models (Sequelize)
```

| Capa | Carpeta | Responsabilidad |
| --- | --- | --- |
| Rutas | `src/routes` | URL, método, validaciones de formato (`express-validator`) y permisos (`authenticate`, `authorize`). |
| Controladores | `src/controllers` | Leer la request, llamar a un servicio y armar la respuesta HTTP. Sin reglas de negocio. |
| Servicios | `src/services` | Reglas de negocio y acceso a datos. No conocen `req` ni `res`. |
| Modelos | `src/models` | Tablas y relaciones (`sequelize-typescript`). |

## Servicios

| Servicio | Qué hace |
| --- | --- |
| `AuthService` | Login (emite el JWT), pedido de recuperación de contraseña y restablecimiento con token. |
| `ArqueroService` | Registro, listado público, detalle público y completo, edición (admin y perfil propio) y baja de arqueros. |
| `TorneoService` | Alta, listados (activos, por año, Copa CARPO), edición, baja lógica y categorías por modalidad. |
| `ParticipacionService` | Inscripción y desinscripción (con sus permisos), listados por torneo y por arquero y carga de resultados. |
| `CopaService` | Cálculo de puntos de la Copa y tablas de posiciones (general y por categoría). |

## Repositorios

Por ahora no hay capa de repositorios: los servicios consultan los modelos de Sequelize directamente. Un modelo define la tabla, sus columnas y sus relaciones; un repositorio sería la capa que guarda las consultas. Con Sequelize esa capa sería casi un pase directo, así que no se agrega por sistema. Se extrae una consulta a un repositorio cuando la usan dos o más servicios (por ejemplo, las participaciones de una edición de la Copa en `CopaService` y en `ParticipacionService`) o cuando conviene probar un servicio sin base de datos.

## Errores

Un servicio que no puede completar la operación lanza `ErrorDeServicio(status, mensaje)` (`src/utils/ErrorDeServicio.ts`). El controlador lo captura con `responderError` (`src/utils/responderError.ts`), que responde con ese status y mensaje, o con un 500 genérico si el error es otro. El nombre del campo del JSON es `error`, salvo en recuperación y restablecimiento de contraseña, que usan `message`.

## Cómo agregar un módulo nuevo

1. Crear `src/services/AlgoService.ts` con la lógica, como métodos estáticos que reciben datos simples y devuelven datos o lanzan `ErrorDeServicio`.
2. Crear `src/controllers/algoController.ts` que llame al servicio y use `responderError` en el `catch`.
3. Crear `src/routes/algo.ts` con las validaciones y permisos, y montarlo en `src/app.ts`.
4. Escribir las pruebas en `tests/characterization` (a través de la API con `supertest`) y, si hay lógica pura, en `tests/unit`.

## Pruebas

- `npm test` corre Jest contra la base `carpo_test` (configurada en `.env.test`). Se niega a correr si `DB_NAME` no termina en `_test`.
- `tests/helpers` tiene las fábricas de datos (`crearArquero`, `crearTorneo`, `crearParticipacion`) y `cookieDe` para autenticar sin pasar por el login.
- `npm run seed` carga las categorías por modalidad (idempotente). No corre en cada arranque.

## Arranque

`src/app.ts` arma Express sin tocar la base (se importa en las pruebas). `src/index.ts` conecta a la base y escucha el puerto.

## Base de datos y migraciones

El esquema de la base lo manejan migraciones versionadas (`src/database/migrations`), no `db.sync()`. Cada archivo exporta `up` y `down`.

| Comando | Qué hace |
| --- | --- |
| `npm run migrate` | Aplica las migraciones pendientes. En una base vacía arma todas las tablas. |
| `npm run migrate:down` | Revierte la última migración aplicada. |
| `npm run migrate:status` | Lista las aplicadas y las pendientes. |
| `npm run migrate:crear -- nombre` | Crea un archivo de migración nuevo con la plantilla. |

Reglas:

- Una migración ya aplicada en producción no se edita: se crea otra.
- Las migraciones no importan los modelos (los modelos cambian; la migración tiene que seguir haciendo lo mismo). Los tipos y valores se escriben a mano.
- Toda migración debe tener su `down`, salvo la baseline, que no se revierte porque en una base existente borraría datos.
- La migración baseline reproduce el esquema que había al pasar de `db.sync()` a migraciones. En una base que ya existe solo se registra, no cambia nada.
- Al arrancar, la API avisa si hay migraciones pendientes; en producción se niega a arrancar.
- Las pruebas (`npm test`) recrean `carpo_test` y la arman con las migraciones. Una prueba compara ese esquema con los modelos y falla si divergen.

Después de cambiar un modelo hay que escribir la migración que lo acompaña; si no, esa prueba falla.

## Copa y ediciones

- `Copa` es la serie (por ejemplo "Copa CARPO") y `Edicion` es un año de esa serie: una Copa tiene muchas ediciones, y una edición es única por Copa y año. Los torneos apuntan a su edición con `torneos.edicionId` (nullable; `esCopaCARPO` y `anio` siguen por compatibilidad hasta terminar la migración).
- Una edición no tiene fechas propias: está abierta (`EN_CURSO`) o cerrada (`FINALIZADA`) y se cierra cuando se juega su último torneo, aunque sea en otro año calendario. Solo puede haber una abierta a la vez; los torneos nuevos van por defecto a la abierta.
- Decisión (2026-12-01): las categorías y divisiones son globales y no cambian por edición (la tabla `categorias_modalidades` se mantiene), y las reglas de puntaje son fijas para todas las ediciones (`docs/puntaje.md`). La edición no guarda ninguna de las dos cosas. Solo se revisaría si cambia el reglamento de FATARCO.
- El año es un dato de la edición, nunca una constante del código.
- Asignar los torneos existentes a una edición: `docs/migracion-edicion.md`.

### API de ediciones

| Ruta | Quién | Qué hace |
| --- | --- | --- |
| `GET /api/ediciones` | público | Lista las ediciones, la más nueva primero. |
| `GET /api/ediciones/vigente` | público | La más reciente que ya no es borrador (la que la web muestra por defecto). |
| `GET /api/ediciones/anio/:anio` | público | Una edición con sus torneos activos. |
| `POST /api/ediciones` | ADMIN, SUPERADMIN | Crea la edición de un año, abierta, clonando la anterior (o `clonarDeAnio`): nombre y valor de inscripción. Falla con 409 si hay otra edición abierta. No copia torneos, inscriptos ni resultados. |
| `PUT /api/ediciones/:id` | ADMIN, SUPERADMIN | Edita nombre, fechas y valor. No el año. No si está cerrada. |
| `PATCH /api/ediciones/:id/estado` | ADMIN, SUPERADMIN | Avanza de a un estado. Cerrar exige que no queden torneos abiertos. Reabrir una cerrada (`FINALIZADA` a `EN_CURSO`) es solo del SUPERADMIN. |
| `GET /api/ediciones/registro` | SUPERADMIN | Registro de cambios de las ediciones (`?entidadId=` para una sola). |

### Edición cerrada

Una edición en estado `FINALIZADA` bloquea, con un 409 y un mensaje claro: editar o dar de baja sus torneos, crear torneos en ella, inscribir, desinscribir y cargar resultados (también a los admin). Se resuelve en `EdicionService.asegurarAbierta`, que usan `TorneoService` y `ParticipacionService`.

### Torneos y ediciones

- Un torneo creado con `edicionId` toma el año de la edición y queda como de la Copa. Si es de la Copa y existe la edición de su año, se vincula solo.
- Las tablas y los listados de la Copa de un año usan los torneos de la edición de ese año. Si el año no tiene edición (años anteriores a 2026), siguen saliendo por `esCopaCARPO` y `anio`, como antes. Las rutas por año no cambiaron de forma.

### Registro de cambios

Tabla `registro_cambios` (quién, acción, entidad, entidadId, valor anterior y nuevo, fecha). Es genérica: las ediciones la usan hoy (`EDICION_CREADA`, `EDICION_ACTUALIZADA`, `EDICION_ESTADO_CAMBIADO`, `EDICION_CERRADA`, `EDICION_REABIERTA`) y otras entidades pueden usarla después a través de `RegistroService`.

