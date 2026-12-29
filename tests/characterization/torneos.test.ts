import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import { crearArquero, crearTorneo } from '../helpers/factories'
import { Torneo } from '../../src/models/Torneo'

beforeEach(limpiarBase)
afterAll(cerrarBase)

const cuerpoTorneo = (overrides: Record<string, unknown> = {}) => ({
  nombre: 'Fecha 1',
  modalidad: '3D',
  fechaInicio: '2026-05-10T10:00:00.000Z',
  lugar: 'Club',
  anio: 2026,
  ...overrides
})

describe('crear y editar torneos', () => {
  it('un admin crea un torneo', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send(cuerpoTorneo({ esCopaCARPO: true }))

    expect(res.status).toBe(201)
    expect(res.body.message).toBe('Torneo creado exitosamente')
    expect(res.body.torneo).toMatchObject({ nombre: 'Fecha 1', anio: 2026, esCopaCARPO: true, activo: true })
  })

  it('ignora campos que no se pueden escribir, como el id', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const existente = await crearTorneo()

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send(cuerpoTorneo({ id: existente.id }))

    expect(res.status).toBe(201)
    expect(res.body.torneo.id).not.toBe(existente.id)
    expect(await Torneo.count()).toBe(2)
  })

  it('un admin edita un torneo; si no existe responde 404', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const torneo = await crearTorneo()

    const ok = await request(app)
      .put(`/api/torneos/${torneo.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Renombrado', estado: 'CERRADO' })
    expect(ok.status).toBe(200)
    expect(ok.body.torneo).toMatchObject({ nombre: 'Renombrado', estado: 'CERRADO' })

    const noExiste = await request(app)
      .put('/api/torneos/99999')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'X' })
    expect(noExiste.status).toBe(404)
    expect(noExiste.body.error).toBe('Torneo no encontrado')
  })

  it('eliminar es una baja logica: el torneo queda inactivo y deja de listarse', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const torneo = await crearTorneo()

    const res = await request(app)
      .delete(`/api/torneos/${torneo.id}`)
      .set('Cookie', cookieDe(admin))

    expect(res.status).toBe(200)
    await torneo.reload()
    expect(torneo.activo).toBe(false)
    const lista = await request(app).get('/api/torneos')
    expect(lista.body.total).toBe(0)
  })
})

describe('consulta de torneos', () => {
  it('lista los activos del mas nuevo al mas viejo', async () => {
    await crearTorneo({ nombre: 'Viejo', fechaInicio: new Date('2026-03-01') })
    await crearTorneo({ nombre: 'Nuevo', fechaInicio: new Date('2026-09-01') })
    await crearTorneo({ nombre: 'Inactivo', activo: false })

    const res = await request(app).get('/api/torneos')

    expect(res.status).toBe(200)
    expect(res.body.total).toBe(2)
    expect(res.body.torneos.map((t: any) => t.nombre)).toEqual(['Nuevo', 'Viejo'])
  })

  it('obtiene un torneo por id y responde 404 si no existe', async () => {
    const torneo = await crearTorneo()

    const ok = await request(app).get(`/api/torneos/${torneo.id}`)
    expect(ok.status).toBe(200)
    expect(ok.body.torneo.id).toBe(torneo.id)

    const noExiste = await request(app).get('/api/torneos/99999')
    expect(noExiste.status).toBe(404)
  })

  it('filtra por año y, aparte, por Copa CARPO del año', async () => {
    await crearTorneo({ nombre: 'Copa 2026', anio: 2026, esCopaCARPO: true })
    await crearTorneo({ nombre: 'Libre 2026', anio: 2026, esCopaCARPO: false })
    await crearTorneo({ nombre: 'Copa 2027', anio: 2027, esCopaCARPO: true })

    const delAnio = await request(app).get('/api/torneos/anio/2026')
    expect(delAnio.body.anio).toBe(2026)
    expect(delAnio.body.total).toBe(2)

    const copa = await request(app).get('/api/torneos/copa-carpo/2026')
    expect(copa.body.copa).toBe('Copa CARPO')
    expect(copa.body.torneos.map((t: any) => t.nombre)).toEqual(['Copa 2026'])
  })

  it('lista las categorias de una modalidad y rechaza una modalidad invalida', async () => {
    const ok = await request(app).get('/api/torneos/categorias/3D')
    expect(ok.status).toBe(200)
    expect(ok.body.categoriasEspecificas.length).toBeGreaterThan(0)
    expect(ok.body.categoriasEspecificas.every((c: any) => c.modalidad === '3D')).toBe(true)

    const mala = await request(app).get('/api/torneos/categorias/FLECHA')
    expect(mala.status).toBe(400)
  })
})
