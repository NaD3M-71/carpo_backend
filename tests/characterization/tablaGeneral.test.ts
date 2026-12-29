import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { crearArquero, crearTorneo, crearParticipacion } from '../helpers/factories'
import { Participacion } from '../../src/models/Participacion'

beforeEach(limpiarBase)
afterAll(cerrarBase)

describe('GET /api/participaciones/tabla-general/:anio', () => {
  it('sin torneos del año devuelve la tabla vacia', async () => {
    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ anio: 2026, total: 0, tablaGeneral: [] })
  })

  it('suma los puntos por arquero, cuenta torneos y ordena de mayor a menor', async () => {
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const beto = await crearArquero({ nombre: 'Beto', apellido: 'Ruiz' })
    const t1 = await crearTorneo()
    const t2 = await crearTorneo()

    await crearParticipacion({ arquero: ana, torneo: t1, puntosTotal: 2 })
    await crearParticipacion({ arquero: ana, torneo: t2, puntosTotal: 3 })
    await crearParticipacion({ arquero: beto, torneo: t1, puntosTotal: 4 })

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.status).toBe(200)
    expect(res.body.anio).toBe(2026)
    expect(res.body.total).toBe(2)
    expect(res.body.tablaGeneral).toEqual([
      expect.objectContaining({
        posicion: 1,
        arqueroId: ana.id,
        arquero: 'Ana Paz',
        puntosTotal: 5,
        torneosParticipados: 2
      }),
      expect.objectContaining({
        posicion: 2,
        arqueroId: beto.id,
        arquero: 'Beto Ruiz',
        puntosTotal: 4,
        torneosParticipados: 1
      })
    ])
  })

  it('incluye datos del arquero en cada fila', async () => {
    const ana = await crearArquero({ tipoArco: 'COMPUESTO', sexo: 'FEMENINO', categoriaGeneral: 'SENIOR' })
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: ana, torneo, puntosTotal: 1 })

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.body.tablaGeneral[0]).toMatchObject({
      sexo: 'FEMENINO',
      arcos: ['COMPUESTO']
    })
  })

  it('lista los arcos con los que el arquero tiro en la temporada, segun cada participacion', async () => {
    // El perfil dice COMPUESTO, pero en un torneo tiro con RECURVO.
    const ana = await crearArquero({ tipoArco: 'COMPUESTO' })
    const t1 = await crearTorneo()
    const t2 = await crearTorneo()
    const t3 = await crearTorneo()
    await crearParticipacion({ arquero: ana, torneo: t1, puntosTotal: 1 })
    await crearParticipacion({ arquero: ana, torneo: t2, puntosTotal: 1, tipoArco: 'RECURVO' })
    await crearParticipacion({ arquero: ana, torneo: t3, puntosTotal: 1 })

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.body.tablaGeneral).toHaveLength(1)
    expect(res.body.tablaGeneral[0].puntosTotal).toBe(3)
    expect([...res.body.tablaGeneral[0].arcos].sort()).toEqual(['COMPUESTO', 'RECURVO'])
  })

  it('ignora torneos de otro año y torneos que no son de la Copa CARPO', async () => {
    const ana = await crearArquero()
    const copa2026 = await crearTorneo({ anio: 2026, esCopaCARPO: true })
    const copa2025 = await crearTorneo({ anio: 2025, esCopaCARPO: true })
    const amistoso = await crearTorneo({ anio: 2026, esCopaCARPO: false })

    await crearParticipacion({ arquero: ana, torneo: copa2026, puntosTotal: 2 })
    await crearParticipacion({ arquero: ana, torneo: copa2025, puntosTotal: 10 })
    await crearParticipacion({ arquero: ana, torneo: amistoso, puntosTotal: 20 })

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.body.total).toBe(1)
    expect(res.body.tablaGeneral[0]).toMatchObject({ puntosTotal: 2, torneosParticipados: 1 })
  })

  it('los invitados no suman a la tabla', async () => {
    const torneo = await crearTorneo()
    const ana = await crearArquero()
    await crearParticipacion({ arquero: ana, torneo, puntosTotal: 3 })
    // invitado: sin arquero
    const base = await Participacion.findOne({ where: { arqueroId: ana.id } })
    await Participacion.create({
      arqueroId: null,
      torneoId: torneo.id,
      categoriaEspecificaId: base!.categoriaEspecificaId,
      tipoArco: 'RECURVO',
      sexo: 'MASCULINO',
      esInvitado: true,
      invitadoNombre: 'Invitado',
      invitadoApellido: 'Uno',
      puntosTotal: 50
    } as any)

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.body.total).toBe(1)
    expect(res.body.tablaGeneral[0].arqueroId).toBe(ana.id)
  })

  it('rechaza un año fuera de rango', async () => {
    const res = await request(app).get('/api/participaciones/tabla-general/1999')

    expect(res.status).toBe(400)
    expect(res.body.errors[0].msg).toBe('Año no válido')
  })

  it('una participacion sin arquero (huerfana) no rompe la tabla', async () => {
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const beto = await crearArquero({ nombre: 'Beto', apellido: 'Ruiz' })
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: ana, torneo, puntosTotal: 2 })
    const huerfana = await crearParticipacion({ arquero: beto, torneo, puntosTotal: 9 })
    await Participacion.update({ arqueroId: null } as any, { where: { id: huerfana.id } })

    const res = await request(app).get('/api/participaciones/tabla-general/2026')

    expect(res.status).toBe(200)
    expect(res.body.total).toBe(1)
    expect(res.body.tablaGeneral[0]).toMatchObject({ arquero: 'Ana Paz', puntosTotal: 2 })
  })
})
