import express from 'express' 
import morgan from 'morgan'
import cors from 'cors'
import cookieParser from 'cookie-parser'

//rutas
import authRouter from './routes/auth'
import arqueroRouter from './routes/arqueros'
import torneoRouter from './routes/torneos'
import edicionRouter from './routes/ediciones'
import participacionRouter from './routes/participaciones'
import galeriaRouter from './routes/galerias'
import commonRoutes from './routes/routes'

const app = express()
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT','PATCH', 'DELETE'],
    credentials: true
  })
)
app.use(morgan('dev'))
app.use(cookieParser())

app.use(express.json())
app.get('/', (req, res) => {
  res.json({ ok: true });
});

//rutas
app.use('/api/arqueros', authRouter)
app.use('/api/arqueros', arqueroRouter)
app.use('/api/torneos', torneoRouter)
app.use('/api/ediciones', edicionRouter)
app.use('/api/participaciones', participacionRouter)
app.use('/api/galerias', galeriaRouter)
app.use('/', commonRoutes)

export default app