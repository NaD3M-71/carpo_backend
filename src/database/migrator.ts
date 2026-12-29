import { Umzug, SequelizeStorage } from 'umzug';
import { db } from '../config/db';

// Migraciones versionadas del esquema. Cada archivo de ./migrations exporta
// `up` y `down` y recibe el QueryInterface de Sequelize como contexto.
// Una migracion NUNCA importa los modelos: los modelos cambian con el tiempo y
// una migracion ya escrita tiene que seguir haciendo lo mismo.
export const migrator = new Umzug({
  migrations: {
    glob: ['migrations/*.{ts,js}', { cwd: __dirname, ignore: ['**/*.d.ts'] }],
    // `require` propio (en vez del de Umzug) para que funcione igual con
    // ts-node, con Jest y con el codigo compilado en dist.
    resolve: ({ name: archivo, path: ruta, context }) => {
      const migracion = require(ruta as string);
      // El nombre registrado en la tabla `migraciones` no depende de la
      // extension: con ts-node el archivo es .ts y en dist es .js, pero tiene
      // que ser la misma migracion. Se guarda siempre con .ts (asi estan
      // registradas las que ya se aplicaron).
      const name = archivo.replace(/\.js$/, '.ts');
      return {
        name,
        up: async () => migracion.up({ name, path: ruta, context }),
        down: async () => migracion.down({ name, path: ruta, context })
      };
    }
  },
  context: db.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize: db, modelName: 'Migracion', tableName: 'migraciones' }),
  logger: console
});

export type Migracion = typeof migrator._types.migration;
