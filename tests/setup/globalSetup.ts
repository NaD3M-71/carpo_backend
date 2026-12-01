import './env'
import mysql from 'mysql2/promise'

export default async function globalSetup() {
  const nombre = process.env.DB_NAME as string

  // 1. Crear la base de prueba si no existe
  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  })
  await conexion.query(`CREATE DATABASE IF NOT EXISTS \`${nombre}\``)
  await conexion.end()

  // 2. Recrear las tablas desde cero y sembrar las categorias
  const { db } = require('../../src/config/db')
  const { sembrarCategorias } = require('../../src/seeders/CategoriaModalidadSeeder')
  await db.sync({ force: true })
  await sembrarCategorias()
  await db.close()
}
