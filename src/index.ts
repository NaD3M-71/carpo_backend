import app from './app'
import { db } from './config/db'
import { migrator } from './database/migrator'

async function connectDB() {
    try {
        await db.authenticate()
        console.log('Conexión exitosa a la BD')

        // El esquema lo manejan las migraciones (npm run migrate), no db.sync().
        const pendientes = await migrator.pending()
        if (pendientes.length > 0) {
            const nombres = pendientes.map(m => m.name).join(', ')
            console.error(`Hay migraciones pendientes: ${nombres}. Ejecutá "npm run migrate" antes de arrancar.`)
            if (process.env.NODE_ENV === 'production') {
                process.exit(1)
            }
        }
    } catch (error) {
        console.log('Error al conectar a la BD:', error)
    }
}

connectDB()

const port = process.env.PORT || 4000

app.listen(port, () => {
    console.log(`REST API en el puerto ${port}`)
})
