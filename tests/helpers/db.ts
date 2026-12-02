import { db } from '../../src/config/db'

// Vacia las tablas de datos entre pruebas. NO toca categorias_modalidades,
// que se siembra una sola vez en el setup global.
export async function limpiarBase(): Promise<void> {
  await db.query('SET FOREIGN_KEY_CHECKS = 0')
  for (const tabla of ['registro_cambios', 'participaciones', 'torneos', 'ediciones', 'copas', 'galerias', 'arqueros']) {
    await db.query(`TRUNCATE TABLE \`${tabla}\``)
  }
  await db.query('SET FOREIGN_KEY_CHECKS = 1')
}

export async function cerrarBase(): Promise<void> {
  await db.close()
}
