import path from 'path'
import dotenv from 'dotenv'

// Carga .env.test pisando cualquier variable previa, antes de que se importe config/db
dotenv.config({ path: path.resolve(__dirname, '../../.env.test'), override: true })

// Guardia: las pruebas nunca deben tocar una base que no sea de prueba
const nombre = process.env.DB_NAME ?? ''
if (!nombre.endsWith('_test')) {
  throw new Error(
    `Las pruebas se niegan a correr: DB_NAME="${nombre}" no termina en "_test". Revisá backend/.env.test`
  )
}
