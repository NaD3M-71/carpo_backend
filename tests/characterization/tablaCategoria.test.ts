import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { crearArquero, crearTorneo, crearParticipacion } from '../helpers/factories'
import { Participacion } from '../../src/models/Participacion'

beforeEach(limpiarBase)
afterAll(cerrarBase)

describe('GET /api/participaciones/tabla-categoria/:anio/:tipoArco', () => {
  it('sin datos devuelve senior y escuela vacios y filtroSexo "Todos"', async () => {
    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      anio: 2026,
      tipoArco: 'RECURVO',
      filtroSexo: 'Todos',
      senior: { total: 0, ranking: [] },
      escuela: { total: 0, ranking: [] }
    })
  })

  it('separa SENIOR y ESCUELA segun la categoria de la inscripcion y ordena por puntos', async () => {
    const senior1 = await crearArquero({ nombre: 'Sara', apellido: 'Uno', categoriaGeneral: 'SENIOR' })
    const senior2 = await crearArquero({ nombre: 'Saul', apellido: 'Dos', categoriaGeneral: 'SENIOR' })
    const escolar = await crearArquero({ nombre: 'Esco', apellido: 'Lar', categoriaGeneral: 'ESCUELA' })
    const torneo = await crearTorneo()

    await crearParticipacion({ arquero: senior1, torneo, puntosTotal: 2 })
    await crearParticipacion({ arquero: senior2, torneo, puntosTotal: 5 })
    await crearParticipacion({ arquero: escolar, torneo, puntosTotal: 1 })

    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO')

    expect(res.status).toBe(200)
    expect(res.body.senior.total).toBe(2)
    expect(res.body.senior.ranking.map((f: any) => f.arquero)).toEqual(['Saul Dos', 'Sara Uno'])
    expect(res.body.senior.ranking[0]).toMatchObject({
      posicion: 1,
      arqueroId: senior2.id,
      puntosTotal: 5,
      torneosParticipados: 1
    })
    expect(res.body.escuela.total).toBe(1)
    expect(res.body.escuela.ranking[0]).toMatchObject({ arquero: 'Esco Lar', puntosTotal: 1 })
  })

  it('filtra por tipo de arco', async () => {
    const recurvo = await crearArquero({ tipoArco: 'RECURVO' })
    const compuesto = await crearArquero({ tipoArco: 'COMPUESTO' })
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: recurvo, torneo, puntosTotal: 3 })
    await crearParticipacion({ arquero: compuesto, torneo, puntosTotal: 9 })

    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/COMPUESTO')

    expect(res.body.tipoArco).toBe('COMPUESTO')
    expect(res.body.senior.total).toBe(1)
    expect(res.body.senior.ranking[0].arqueroId).toBe(compuesto.id)
  })

  it('filtra por sexo con el query param', async () => {
    const hombre = await crearArquero({ sexo: 'MASCULINO' })
    const mujer = await crearArquero({ sexo: 'FEMENINO' })
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: hombre, torneo, puntosTotal: 3 })
    await crearParticipacion({ arquero: mujer, torneo, puntosTotal: 4 })

    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO?sexo=FEMENINO')

    expect(res.body.filtroSexo).toBe('FEMENINO')
    expect(res.body.senior.total).toBe(1)
    expect(res.body.senior.ranking[0].arqueroId).toBe(mujer.id)
  })

  it('ignora torneos de otro año y los que no son Copa CARPO', async () => {
    const ana = await crearArquero()
    const copa = await crearTorneo({ anio: 2026 })
    const vieja = await crearTorneo({ anio: 2025 })
    const amistoso = await crearTorneo({ anio: 2026, esCopaCARPO: false })
    await crearParticipacion({ arquero: ana, torneo: copa, puntosTotal: 1 })
    await crearParticipacion({ arquero: ana, torneo: vieja, puntosTotal: 7 })
    await crearParticipacion({ arquero: ana, torneo: amistoso, puntosTotal: 7 })

    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO')

    expect(res.body.senior.ranking).toHaveLength(1)
    expect(res.body.senior.ranking[0]).toMatchObject({ puntosTotal: 1, torneosParticipados: 1 })
  })

  it('rechaza tipo de arco, año y sexo no validos', async () => {
    const tipo = await request(app).get('/api/participaciones/tabla-categoria/2026/FLECHA')
    const anio = await request(app).get('/api/participaciones/tabla-categoria/1/RECURVO')
    const sexo = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO?sexo=X')

    expect(tipo.status).toBe(400)
    expect(anio.status).toBe(400)
    expect(sexo.status).toBe(400)
  })

  it('una participacion sin arquero (huerfana) no rompe la tabla', async () => {
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const beto = await crearArquero({ nombre: 'Beto', apellido: 'Ruiz' })
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: ana, torneo, puntosTotal: 2 })
    const huerfana = await crearParticipacion({ arquero: beto, torneo, puntosTotal: 9 })
    await Participacion.update({ arqueroId: null } as any, { where: { id: huerfana.id } })

    const res = await request(app).get('/api/participaciones/tabla-categoria/2026/RECURVO')

    expect(res.status).toBe(200)
    expect(res.body.senior.total).toBe(1)
    expect(res.body.senior.ranking[0]).toMatchObject({ arquero: 'Ana Paz', puntosTotal: 2 })
  })
})
