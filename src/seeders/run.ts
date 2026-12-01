import { db } from '../config/db'
import { sembrarCategorias } from './CategoriaModalidadSeeder'

async function run() {
    try {
        await db.authenticate()
        await db.sync({ alter: false })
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
