import app from './app'
import { db } from './config/db'

async function connectDB() {
    try {
        await db.authenticate()
        await db.sync({ alter: false })
        console.log('Conexión exitosa a la BD')
    } catch (error) {
        console.log('Error al conectar a la BD:', error)
    }
}

connectDB()

const port = process.env.PORT || 4000

app.listen(port, () => {
    console.log(`REST API en el puerto ${port}`)
})
