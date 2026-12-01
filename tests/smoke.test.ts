import request from 'supertest'
import app from '../src/app'
import { db } from '../src/config/db'

afterAll(async () => {
  await db.close()
})

describe('smoke', () => {
  it('GET / responde ok', async () => {
    const res = await request(app).get('/')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })

  it('la conexion apunta a la base de prueba', () => {
    expect(db.getDatabaseName().endsWith('_test')).toBe(true)
  })
})
