# Despliegue de la Fase 1 (Copa por ediciones) a produccion

Produccion hoy: backend en el VPS (Ubuntu, PM2, Nginx), base MySQL en filess.io, frontend en Netlify. Este documento se sigue de arriba a abajo el dia del despliegue. Cada paso dice como verificar que salio bien y como volver atras.

## Por que este orden

- El codigo viejo (`main`) usa `db.sync({ alter: false })`: solo crea tablas que faltan y nunca altera. Las migraciones nuevas son aditivas (tablas `copas`, `ediciones` y `registro_cambios`, columna `torneos.edicionId` nullable y el valor `TESORERO` en el rol). Por eso el codigo viejo sigue funcionando con la base ya migrada. Esto permite migrar primero, desplegar despues y volver atras sin tocar la base.
- El codigo nuevo, con `NODE_ENV=production`, se cierra solo si hay migraciones pendientes. Siempre se migra antes de arrancarlo.
- Las migraciones, los respaldos y los scripts se corren desde la PC, conectandose directo a la base de filess.io (no hace falta tunel). El VPS tiene 1 GB de RAM y no se usa para compilar TypeScript con `ts-node`.
- Las migraciones se registran siempre con extension `.ts`, aunque se corran desde `dist` (`.js`). Asi una base migrada desde la PC con `ts-node` y el backend compilado del VPS ven las mismas migraciones aplicadas.
- El frontend va al final: pide endpoints (`/api/ediciones`) que solo existen en el backend nuevo.

## Datos que hay que tener a mano

- Datos de la base de produccion: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (los mismos que tiene el `.env` del VPS; el host y el puerto estan tambien en el panel de filess.io).
- Acceso SSH al VPS y el nombre del proceso en PM2 (`pm2 list`).

## A. Ensayo (sin tocar produccion)

1. Respaldar produccion (paso B3) y restaurarlo en una base local descartable `carpo_ensayo` (`docs/respaldo.md`, seccion 2).
2. Apuntar la sesion de PowerShell a esa base local (ver "Sesion segura" mas abajo, con `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_NAME=carpo_ensayo` y el usuario y la contrasena de tu MySQL local) y correr:
   ```
   npm run migrate
   npx ts-node src/scripts/migrarEdicion.ts 2026
   npx ts-node src/scripts/migrarEdicion.ts 2026 --aplicar
   npm run verificar:puntos
   ```
3. Levantar el backend y el frontend contra esa base y recorrer la web: ranking 2026, torneos viejos, "Ver ediciones pasadas", Panel > Ediciones, crear la 2027, cargar un torneo, cerrar 2027, crear 2028.
4. Comparar el ranking 2026 con el de produccion actual: tiene que ser identico.
5. Probar el codigo compilado: `npm run build` y `node dist/database/migrar.js status` (tiene que listar las 5 migraciones aplicadas).

Si algo del ensayo falla, se arregla en la rama y se repite. Produccion no se toco.

## Sesion segura para apuntar a otra base

No edites el `.env` para apuntar a produccion: es facil olvidarse de volverlo. Define las variables solo en la sesion de PowerShell (dotenv no pisa las variables que ya existen):

```
$env:DB_HOST = "HOST_DE_FILESS_IO"
$env:DB_PORT = "PUERTO_DE_FILESS_IO"
$env:DB_NAME = "NOMBRE_DE_LA_BASE_DE_PRODUCCION"
$env:DB_USER = "USUARIO_DE_PRODUCCION"
$env:DB_PASSWORD = "CONTRASENA_DE_PRODUCCION"
```

Todos los scripts imprimen `Base: ...` al arrancar. Verificar que sea la de produccion antes de aplicar nada. Al terminar, cerrar la ventana de PowerShell: las variables desaparecen y el `.env` sigue apuntando a desarrollo.

## B. Dia del despliegue

Elegir un horario de poca actividad. No hace falta cortar la web: el unico corte es el reinicio de PM2 (segundos). Hay que evitar que se creen torneos entre los pasos B5 y B7.

1. **Codigo listo.** `git status` limpio en `backend` y `frontend`, `npm test` en verde (156 de 156 al 2026-12-28) y la rama `Feature/copa-2027` subida al remoto en ambos repositorios.

2. **Conexion a la base.** Comprobar que la PC llega a filess.io (no se necesita tunel):
   ```
   mysql -h HOST_DE_FILESS_IO -P PUERTO_DE_FILESS_IO -u USUARIO -p -e "SELECT 1"
   ```
   Si el plan de filess.io limita las conexiones simultaneas y falla por eso, reintentar o hacerlo en un momento de poco uso.

3. **Respaldo y verificacion.**
   ```
   mysqldump -h HOST_DE_FILESS_IO -P PUERTO_DE_FILESS_IO -u USUARIO -p --single-transaction --no-tablespaces --default-character-set=utf8mb4 --result-file=respaldo-AAAA-MM-DD.sql NOMBRE_DE_LA_BASE
   ```
   Si el usuario no tiene permisos para rutinas o triggers, no se las pidas: la base no los usa. Si al restaurar en MySQL local aparece un error de collation desconocida, avisar antes de seguir.
   Verificar el respaldo restaurandolo en una base local descartable y comparando conteos (`docs/respaldo.md`, seccion 2). El archivo `.sql` tiene datos personales: no va al repositorio y se guarda en un lugar privado.

4. **Migrar el esquema.** Con la sesion segura:
   ```
   npm run migrate:status
   npm run migrate
   ```
   Tienen que quedar aplicadas: baseline (se registra sin tocar nada), agregar-copas-y-ediciones, agregar-registro-de-cambios, simplificar-ediciones y agregar-rol-tesorero. Comprobar que la web actual (codigo viejo) sigue andando.

5. **Asignar la edicion 2026.** La final de 2026 ya se jugo, asi que la edicion queda cerrada (`FINALIZADA`, el valor por defecto):
   ```
   npx ts-node src/scripts/migrarEdicion.ts 2026
   npx ts-node src/scripts/migrarEdicion.ts 2026 --aplicar
   npm run verificar:puntos
   ```
   Sin `--aplicar` el script solo simula. Mirar que diga `Modo: APLICAR` en la segunda corrida. Si el comando avisa que hay torneos de 2026 todavia abiertos, hay que cerrarlos antes (desde la web actual) y repetir. `verificar:puntos` tiene que dar cero diferencias. Todo el paso ocurre en una transaccion: si algo no coincide, no cambia nada.

6. **Desplegar el backend en el VPS.** Por SSH (el backend esta en `/root/carpo_backend` y corre en PM2 como `carpo_backend`, arrancado con `npm start`):
   ```
   cd /root/carpo_backend
   git fetch
   git checkout Feature/copa-2027     # o main, si ya se hizo el merge
   git pull
   npm ci --include=dev
   npm run build
   pm2 restart carpo_backend
   pm2 logs carpo_backend --lines 30
   ```
   El log tiene que mostrar la conexion exitosa y ninguna migracion pendiente. Si `npm run build` se queda sin memoria en el VPS, compilar en la PC y copiar la carpeta `dist` por `scp`. El `.env` del VPS no cambia: el codigo nuevo no agrega variables de entorno. Como ese `.env` no define `NODE_ENV`, el backend no se cierra si hubiera migraciones pendientes: solo lo avisa en el log. Por eso hay que mirar el log y no asumir que arranco bien.

7. **Prueba rapida del backend** (con el frontend viejo todavia en Netlify):
   - `GET /api/ediciones/vigente` responde.
   - Login de un administrador.
   - El listado de torneos y el ranking de la Copa 2026 muestran lo mismo que antes.

8. **Frontend.** Hacer el merge de la rama del frontend a `main`: Netlify despliega solo. Probar en el navegador: Torneos, "Ver ediciones pasadas", Copa CARPO 2026, y con la cuenta superadmin el Panel > Ediciones.

9. **Abrir la edicion 2027.** Cuando haga falta cargar el primer torneo de 2027: Panel > Ediciones > crear edicion 2027. Como 2026 ya esta cerrada, no hay nada mas que cerrar.

10. **Limpieza.** Cerrar las ventanas de PowerShell con las variables de produccion. Guardar el respaldo hasta confirmar que todo anda bien durante unos dias.

## C. Marcha atras

| Que falla | Que se hace |
|---|---|
| El backend nuevo no arranca o falla | En el VPS: `git checkout main`, `npm ci`, `npm run build`, `pm2 restart carpo_backend`. El esquema nuevo no molesta al codigo viejo. |
| El frontend se ve mal | En Netlify, publicar el deploy anterior (Deploys > el anterior > Publish deploy). |
| La asignacion de la edicion salio mal | `npx ts-node src/scripts/migrarEdicion.ts 2026 --revertir --aplicar` (con la sesion segura). |
| Una migracion salio mal | `npm run migrate:down`, una vez por cada migracion, de la ultima a la primera. El baseline no se revierte. |
| Datos danados | Con el backend detenido, restaurar el respaldo (`docs/respaldo.md`, seccion 3). |

Si alguien crea un torneo entre el paso 5 y el 6, queda sin edicion. Se resuelve repitiendo `npx ts-node src/scripts/migrarEdicion.ts 2026 --aplicar`, que es idempotente.
