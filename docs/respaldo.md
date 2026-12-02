# Respaldo y restauración de la base

Antes de aplicar cualquier migración sobre datos reales (en especial la de la edición 2026) hay que tener un respaldo y haber comprobado que se puede restaurar.

Los comandos usan `mysqldump` y `mysql`, que vienen con MySQL. Reemplazá usuario, base y puerto por los de tu entorno (`DB_USER`, `DB_NAME`, `DB_PORT` del `.env`).

Nota para Windows con PowerShell: no uses `>` ni `<` para volcar o restaurar. En Windows PowerShell 5.1, `>` guarda el archivo en UTF-16 y el respaldo queda inservible para restaurar, y `<` ni siquiera existe. Por eso los comandos de abajo usan `--result-file` para respaldar y `source` para restaurar. Si `mysql` o `mysqldump` no se reconocen, usá la ruta completa a la carpeta `bin` de tu instalación de MySQL.

## 1. Respaldar

```
mysqldump -u USUARIO -p -P 3306 --single-transaction --routines --triggers --default-character-set=utf8mb4 --result-file=respaldo-AAAA-MM-DD.sql BASE
```

`--single-transaction` toma una copia consistente sin bloquear las tablas. El archivo `.sql` tiene datos personales de los socios (DNI, teléfono, domicilio): no se sube al repositorio y se guarda en un lugar privado.

## 2. Verificar que el respaldo sirve (restaurar en una base de prueba)

Nunca se prueba la restauración sobre la base real. Se crea una base descartable:

```
mysql -u USUARIO -p -P 3306 -e "CREATE DATABASE carpo_restauracion CHARACTER SET utf8mb4"
mysql -u USUARIO -p -P 3306 --default-character-set=utf8mb4 carpo_restauracion -e "source respaldo-AAAA-MM-DD.sql"
```

Comparar las cantidades entre la base original y la restaurada (la misma consulta en las dos, por ejemplo con `mysql -u USUARIO -p BASE -e "..."` y `mysql -u USUARIO -p carpo_restauracion -e "..."`):

```
SELECT 'arqueros' AS tabla, COUNT(*) AS filas FROM arqueros
UNION ALL SELECT 'torneos', COUNT(*) FROM torneos
UNION ALL SELECT 'participaciones', COUNT(*) FROM participaciones
UNION ALL SELECT 'categorias_modalidades', COUNT(*) FROM categorias_modalidades
UNION ALL SELECT 'galerias', COUNT(*) FROM galerias
UNION ALL SELECT 'suma puntosTotal', SUM(puntosTotal) FROM participaciones;
```

Las dos bases tienen que dar exactamente los mismos números. Si coinciden, el respaldo es válido y se puede borrar la base de prueba:

```
mysql -u USUARIO -p -P 3306 -e "DROP DATABASE carpo_restauracion"
```

## 3. Restaurar sobre la base real (solo ante un problema)

Se hace con la API detenida:

```
mysql -u USUARIO -p -P 3306 -e "DROP DATABASE BASE; CREATE DATABASE BASE CHARACTER SET utf8mb4"
mysql -u USUARIO -p -P 3306 --default-character-set=utf8mb4 BASE -e "source respaldo-AAAA-MM-DD.sql"
```

Después se vuelve a la versión anterior del código y se arranca la API.

## 4. Aplicar una migración con red de seguridad

1. Detener la API (o poner la ventana de mantenimiento).
2. Respaldar (paso 1) y verificar (paso 2).
3. `npm run migrate:status` para ver qué se va a aplicar.
4. `npm run migrate`.
5. Comprobar la web. Si algo falla: `npm run migrate:down` (si la migración tiene reversa) o restaurar el respaldo (paso 3).

## En el VPS y en fly.io

Los comandos son los mismos; solo cambian host, usuario y credenciales. La base de producción no se toca hasta que la comisión apruebe el alcance de la Fase 1.
