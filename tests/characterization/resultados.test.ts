import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import { crearArquero, crearTorneo, crearParticipacion } from '../helpers/factories'
import { Participacion } from '../../src/models/Participacion'

beforeEach(limpiarBase)
afterAll(cerrarBase)

async function escenario() {
  const admin = await crearArquero({ rol: 'ADMIN' })
  const arquero = await crearArquero()
  const torneo = await crearTorneo()
  const participacion = await crearParticipacion({ arquero, torneo })
  return { admin, torneo, participacion }
}

async function cargar(
  admin: any,
  torneoId: number,
  puntaje: Record<string, any>
) {
  return request(app)
    .patch(`/api/participaciones/${torneoId}/resultados`)
    .set('Cookie', cookieDe(admin))
    .send({ puntajes: [puntaje] })
}

describe('PATCH /api/participaciones/:torneoId/resultados', () => {
  it('sin puntajes responde 400', async () => {
    const { admin, torneo } = await escenario()

    const vacio = await request(app)
      .patch(`/api/participaciones/${torneo.id}/resultados`)
      .set('Cookie', cookieDe(admin))
      .send({ puntajes: [] })
    const ausente = await request(app)
      .patch(`/api/participaciones/${torneo.id}/resultados`)
      .set('Cookie', cookieDe(admin))
      .send({})

    expect(vacio.status).toBe(400)
    expect(vacio.body.error).toBe('Se requiere un array de puntajes')
    expect(ausente.status).toBe(400)
  })

  it('guarda los resultados y responde 200', async () => {
    const { admin, torneo, participacion } = await escenario()

    const res = await cargar(admin, torneo.id, {
      id: participacion.id,
      puntajeClasificacion: 312.5,
      posicionClasificacion: 2,
      posicionFinal: 1,
      medalla: 'ORO'
    })

    expect(res.status).toBe(200)
    expect(res.body.message).toBe('Resultados cargados exitosamente')
    const guardada = await Participacion.findByPk(participacion.id)
    expect(guardada).toMatchObject({
      puntajeClasificacion: 312.5,
      posicionClasificacion: 2,
      posicionFinal: 1,
      medalla: 'ORO'
    })
  })

  it('devuelve la lista de resultados con los puntos calculados', async () => {
    const { admin, torneo, participacion } = await escenario()

    const res = await cargar(admin, torneo.id, { id: participacion.id, medalla: 'ORO', puntosExtra: 2 })

    expect(res.body.resultados).toEqual([
      { id: participacion.id, puntosBase: 4, puntosTotal: 6 }
    ])
  })

  it('si alguna participacion no existe responde 404 una sola vez y no guarda ninguna', async () => {
    const { admin, torneo, participacion } = await escenario()

    const res = await request(app)
      .patch(`/api/participaciones/${torneo.id}/resultados`)
      .set('Cookie', cookieDe(admin))
      .send({
        puntajes: [
          { id: participacion.id, medalla: 'ORO' },
          { id: 99999, medalla: 'PLATA' }
        ]
      })

    expect(res.status).toBe(404)
    expect(res.body.error).toBe('Participación no encontrada')
    const sinCambios = await Participacion.findByPk(participacion.id)
    expect(sinCambios?.medalla).toBeNull()
    expect(sinCambios?.puntosTotal).toBe(0)
  })

  it('no permite cargar resultados de una participacion que es de otro torneo (404)', async () => {
    const { admin, participacion } = await escenario()
    const otroTorneo = await crearTorneo()

    const res = await cargar(admin, otroTorneo.id, { id: participacion.id, medalla: 'ORO' })

    expect(res.status).toBe(404)
    expect((await Participacion.findByPk(participacion.id))?.medalla).toBeNull()
  })

  describe('calculo de puntos de la Copa', () => {
    it.each([
      ['sin medalla', undefined, 1],
      ['BRONCE', 'BRONCE', 2],
      ['PLATA', 'PLATA', 3],
      ['ORO', 'ORO', 4]
    ])('participar suma 1 punto y %s da puntosBase %s en total', async (_nombre, medalla, esperado) => {
      const { admin, torneo, participacion } = await escenario()

      await cargar(admin, torneo.id, { id: participacion.id, ...(medalla ? { medalla } : {}) })

      const guardada = await Participacion.findByPk(participacion.id)
      expect(guardada!.puntosBase).toBe(esperado)
      expect(guardada!.puntosTotal).toBe(esperado)
    })

    it('la mejor clasificacion suma 1 punto', async () => {
      const { admin, torneo, participacion } = await escenario()

      await cargar(admin, torneo.id, { id: participacion.id, esMejorClasificacion: true })

      const guardada = await Participacion.findByPk(participacion.id)
      expect(guardada!.puntosBase).toBe(2)
      expect(guardada!.puntosTotal).toBe(2)
    })

    it('los puntos extra suman al total pero no a los puntos base', async () => {
      const { admin, torneo, participacion } = await escenario()

      await cargar(admin, torneo.id, {
        id: participacion.id,
        medalla: 'ORO',
        esMejorClasificacion: true,
        puntosExtra: 2.5
      })

      const guardada = await Participacion.findByPk(participacion.id)
      expect(guardada!.puntosBase).toBe(5)
      expect(guardada!.puntosExtra).toBe(2.5)
      expect(guardada!.puntosTotal).toBe(7.5)
    })

    it('al recargar solo cambia lo enviado y conserva el resto', async () => {
      const { admin, torneo, participacion } = await escenario()

      await cargar(admin, torneo.id, {
        id: participacion.id,
        medalla: 'PLATA',
        esMejorClasificacion: true,
        puntosExtra: 1
      })
      await cargar(admin, torneo.id, { id: participacion.id, posicionFinal: 2 })

      const guardada = await Participacion.findByPk(participacion.id)
      expect(guardada).toMatchObject({
        medalla: 'PLATA',
        esMejorClasificacion: true,
        puntosExtra: 1,
        posicionFinal: 2,
        puntosBase: 4,
        puntosTotal: 5
      })
    })

    it('carga varios participantes en una sola llamada', async () => {
      const admin = await crearArquero({ rol: 'ADMIN' })
      const torneo = await crearTorneo()
      const a = await crearParticipacion({ arquero: await crearArquero(), torneo })
      const b = await crearParticipacion({ arquero: await crearArquero(), torneo })

      const res = await request(app)
        .patch(`/api/participaciones/${torneo.id}/resultados`)
        .set('Cookie', cookieDe(admin))
        .send({
          puntajes: [
            { id: a.id, medalla: 'ORO' },
            { id: b.id, medalla: 'BRONCE' }
          ]
        })

      expect(res.status).toBe(200)
      expect((await Participacion.findByPk(a.id))!.puntosTotal).toBe(4)
      expect((await Participacion.findByPk(b.id))!.puntosTotal).toBe(2)
    })
  })
})

describe('GET participaciones por torneo y por arquero', () => {
  it('lista las participaciones de un torneo con total, arquero y categoria', async () => {
    const torneo = await crearTorneo()
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    await crearParticipacion({ arquero: ana, torneo })

    const res = await request(app).get(`/api/participaciones/torneo/${torneo.id}`)

    expect(res.status).toBe(200)
    expect(res.body.total).toBe(1)
    expect(res.body.participaciones[0].arquero).toMatchObject({ id: ana.id, nombre: 'Ana' })
    expect(res.body.participaciones[0].categoriaEspecifica).toMatchObject({ categoriaGeneral: 'SENIOR' })
  })

  it('lista las participaciones de un arquero con datos del torneo', async () => {
    const torneo = await crearTorneo({ nombre: 'Copa Otoño' })
    const ana = await crearArquero()
    await crearParticipacion({ arquero: ana, torneo })

    const res = await request(app).get(`/api/participaciones/arquero/${ana.id}`)

    expect(res.status).toBe(200)
    expect(res.body.total).toBe(1)
    expect(res.body.participaciones[0].torneo).toMatchObject({
      id: torneo.id,
      nombre: 'Copa Otoño',
      esCopaCARPO: true,
      anio: 2026
    })
  })

  it('rechaza ids no numericos', async () => {
    const a = await request(app).get('/api/participaciones/torneo/abc')
    const b = await request(app).get('/api/participaciones/arquero/abc')

    expect(a.status).toBe(400)
    expect(b.status).toBe(400)
  })
})
