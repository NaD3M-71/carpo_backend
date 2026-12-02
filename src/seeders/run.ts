import { db } from '../config/db'
import { migrator } from '../database/migrator'
import { sembrarCategorias } from './CategoriaModalidadSeeder'

async function run() {
    try {
        await db.authenticate()

        // El seed necesita las tablas: si faltan migraciones, no se siembra.
        const pendientes = await migrator.pending()
        if (pendientes.length > 0) {
            throw new Error('Hay migraciones pendientes. Ejecutá "npm run migrate" antes del seed.')
        }

        await sembrarCategorias()
        console.log('Seed ejecutado correctamente')
    } catch (error) {
        console.log('Error al ejecutar el seed:', error)
        process.exitCode = 1
    } finally {
        await db.close()
    }
}

run()
