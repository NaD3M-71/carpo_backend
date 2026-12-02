import './env'
import mysql from 'mysql2/promise'

export default async function globalSetup() {
  const nombre = process.env.DB_NAME as string

  // 1. Recrear la base de prueba desde cero (env.ts garantiza que termina en _test)
  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
  })
  await conexion.query(`DROP DATABASE IF EXISTS \`${nombre}\``)
  await conexion.query(`CREATE DATABASE \`${nombre}\``)
  await conexion.end()

  // 2. Armar el esquema con las migraciones (asi tambien se prueban) y sembrar las categorias
  const { db } = require('../../src/config/db')
  const { migrator } = require('../../src/database/migrator')
  const { sembrarCategorias } = require('../../src/seeders/CategoriaModalidadSeeder')
  await migrator.up()
  await sembrarCategorias()
  await db.close()
}
