// Uso: npm run migrate            aplica las migraciones pendientes
//      npm run migrate:down       revierte la ultima migracion aplicada
//      npm run migrate:status     lista aplicadas y pendientes
//      npm run migrate:crear -- nombre-de-la-migracion
import fs from 'fs';
import path from 'path';
import { db } from '../config/db';
import { migrator } from './migrator';

const PLANTILLA = `import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

export const up: Migracion = async ({ context: queryInterface }) => {
  // cambios del esquema
};

export const down: Migracion = async ({ context: queryInterface }) => {
  // como deshacerlos
};
`;

const crear = (nombre?: string): void => {
  if (!nombre || !/^[a-z0-9-]+$/.test(nombre)) {
    console.error('Indicá un nombre en minúsculas, números y guiones: npm run migrate:crear -- agregar-ediciones');
    process.exit(1);
  }
  const marca = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const archivo = path.join(__dirname, 'migrations', `${marca}-${nombre}.ts`);
  fs.writeFileSync(archivo, PLANTILLA);
  console.log(`Creada ${archivo}`);
};

async function main(): Promise<void> {
  const [comando, nombre] = process.argv.slice(2);

  if (comando === 'crear') {
    crear(nombre);
    return;
  }

  console.log(`Base: ${process.env.DB_NAME}`);
  await db.authenticate();

  if (comando === 'up') {
    const aplicadas = await migrator.up();
    console.log(aplicadas.length ? `Aplicadas: ${aplicadas.map(m => m.name).join(', ')}` : 'No hay migraciones pendientes.');
  } else if (comando === 'down') {
    const revertidas = await migrator.down();
    console.log(revertidas.length ? `Revertida: ${revertidas.map(m => m.name).join(', ')}` : 'No hay nada para revertir.');
  } else if (comando === 'status') {
    const ejecutadas = await migrator.executed();
    const pendientes = await migrator.pending();
    console.log('Aplicadas:');
    ejecutadas.forEach(m => console.log(`  ${m.name}`));
    console.log('Pendientes:');
    pendientes.forEach(m => console.log(`  ${m.name}`));
  } else {
    console.error('Comando no válido. Usá: up, down, status o crear.');
    process.exitCode = 1;
  }
}

main()
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
