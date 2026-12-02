import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import { crearArquero, crearTorneo, crearParticipacion, buscarCategoria } from '../helpers/factories'
import { Copa } from '../../src/models/Copa'
import { Edicion, EstadoEdicion } from '../../src/models/Edicion'
import { Torneo, EstadoTorneo } from '../../src/models/Torneo'
import { RegistroCambio } from '../../src/models/RegistroCambio'

beforeEach(limpiarBase)
afterAll(cerrarBase)

async function crearEdicion(anio: number, overrides: Record<string, any> = {}) {
  const [copa] = await Copa.findOrCreate({ where: { nombre: 'Copa CARPO' }, defaults: { nombre: 'Copa CARPO' } as any })
  return Edicion.create({
    copaId: copa.id,
    anio,
    nombre: `Copa CARPO ${anio}`,
    estado: EstadoEdicion.EN_CURSO,
    ...overrides
  } as any)
}

const admins = async () => ({
  admin: await crearArquero({ rol: 'ADMIN' }),
  superadmin: await crearArquero({ rol: 'SUPERADMIN' }),
  socio: await crearArquero()
})

describe('lectura publica de ediciones', () => {
  it('lista las ediciones, la mas nueva primero, y no pide sesion', async () => {
    await crearEdicion(2026)
    await crearEdicion(2027)

    const res = await request(app).get('/api/ediciones')

    expect(res.status).toBe(200)
    expect(res.body.ediciones.map((e: any) => e.anio)).toEqual([2027, 2026])
    expect(res.body.ediciones[0].copa.nombre).toBe('Copa CARPO')
  })

  it('la vigente es la edicion abierta', async () => {
    await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })
    await crearEdicion(2027, { estado: EstadoEdicion.EN_CURSO })

    const res = await request(app).get('/api/ediciones/vigente')

    expect(res.status).toBe(200)
    expect(res.body.edicion.anio).toBe(2027)
  })

  it('si todas estan cerradas, la vigente es la mas reciente', async () => {
    await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })
    await crearEdicion(2027, { estado: EstadoEdicion.FINALIZADA })

    const res = await request(app).get('/api/ediciones/vigente')

    expect(res.body.edicion.anio).toBe(2027)
  })

  it('sin ediciones, la vigente responde 404', async () => {
    expect((await request(app).get('/api/ediciones/vigente')).status).toBe(404)
  })

  it('devuelve una edicion por año con sus torneos activos', async () => {
    const edicion = await crearEdicion(2026)
    await crearTorneo({ edicionId: edicion.id })
    await crearTorneo({ edicionId: edicion.id, activo: false })
    await crearTorneo({ anio: 2025 })

    const res = await request(app).get('/api/ediciones/anio/2026')

    expect(res.status).toBe(200)
    expect(res.body.edicion.torneos).toHaveLength(1)
    expect((await request(app).get('/api/ediciones/anio/2031')).status).toBe(404)
    expect((await request(app).get('/api/ediciones/anio/abc')).status).toBe(400)
  })
})

describe('POST /api/ediciones', () => {
  it('solo ADMIN y SUPERADMIN crean ediciones', async () => {
    const { admin, socio } = await admins()

    expect((await request(app).post('/api/ediciones').send({ anio: 2027 })).status).toBe(401)
    expect((await request(app).post('/api/ediciones').set('Cookie', cookieDe(socio)).send({ anio: 2027 })).status).toBe(403)
    expect((await request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio: 2027 })).status).toBe(201)
  })

  it('clona la edicion anterior: nombre base y valor, sin torneos ni inscriptos', async () => {
    const { admin } = await admins()
    const anterior = await crearEdicion(2026, {
      estado: EstadoEdicion.FINALIZADA,
      valorInscripcion: '15000.50'
    })
    const torneo = await crearTorneo({ edicionId: anterior.id })
    await crearParticipacion({ arquero: await crearArquero(), torneo })

    const res = await request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio: 2027 })

    expect(res.status).toBe(201)
    expect(res.body.edicion).toMatchObject({ anio: 2027, nombre: 'Copa CARPO 2027', estado: 'EN_CURSO' })
    expect(Number(res.body.edicion.valorInscripcion)).toBe(15000.5)
    expect(await Torneo.count({ where: { edicionId: res.body.edicion.id } })).toBe(0)
  })

  it('no deja crear una edicion mientras otra siga abierta', async () => {
    const { admin } = await admins()
    await crearEdicion(2026)

    const res = await request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio: 2027 })

    expect(res.status).toBe(409)
    expect(res.body.error).toContain('2026')
  })

  it('permite ajustar el nombre al crear, y no repite un año', async () => {
    const { admin } = await admins()
    await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })

    const ok = await request(app)
      .post('/api/ediciones')
      .set('Cookie', cookieDe(admin))
      .send({ anio: 2027, nombre: 'Copa 2027 especial', valorInscripcion: 20000 })
    expect(ok.body.edicion).toMatchObject({ nombre: 'Copa 2027 especial' })

    const repetida = await request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio: 2027 })
    expect(repetida.status).toBe(409)
  })

  it('valida los datos', async () => {
    const { admin } = await admins()
    const post = (body: any) => request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send(body)

    expect((await post({})).status).toBe(400)
    expect((await post({ anio: 1999 })).status).toBe(400)
    expect((await post({ anio: 2027, valorInscripcion: -5 })).status).toBe(400)
    expect((await post({ anio: 2027, clonarDeAnio: 2020 })).status).toBe(404)
  })

  it('sirve para cualquier año: 2027 y 2028 se crean igual, sin tocar codigo', async () => {
    const { admin } = await admins()
    await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })
    const crear = (anio: number) => request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio })

    const e2027 = await crear(2027)
    expect(e2027.status).toBe(201)
    await request(app).patch(`/api/ediciones/${e2027.body.edicion.id}/estado`).set('Cookie', cookieDe(admin)).send({ estado: 'FINALIZADA' })

    expect((await crear(2028)).status).toBe(201)
  })
})

describe('PUT /api/ediciones/:id', () => {
  it('edita la configuracion pero no el año, y no si esta cerrada', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    const ok = await request(app)
      .put(`/api/ediciones/${edicion.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Nuevo nombre', anio: 2099 })
    expect(ok.status).toBe(200)
    expect(ok.body.edicion).toMatchObject({ nombre: 'Nuevo nombre', anio: 2027 })

    await edicion.update({ estado: EstadoEdicion.FINALIZADA })
    const cerrada = await request(app)
      .put(`/api/ediciones/${edicion.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Otro' })
    expect(cerrada.status).toBe(409)
    expect(cerrada.body.error).toContain('cerrada')
  })
})

describe('PATCH /api/ediciones/:id/estado', () => {
  const cambiar = (usuario: any, id: number, estado: string) =>
    request(app).patch(`/api/ediciones/${id}/estado`).set('Cookie', cookieDe(usuario)).send({ estado })

  it('cierra la edicion abierta', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    const res = await cambiar(admin, edicion.id, 'FINALIZADA')

    expect(res.status).toBe(200)
    expect(res.body.edicion.estado).toBe('FINALIZADA')
  })

  it('rechaza repeticiones, estados que ya no existen e inexistentes', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    expect((await cambiar(admin, edicion.id, 'EN_CURSO')).status).toBe(409)
    expect((await cambiar(admin, edicion.id, 'BORRADOR')).status).toBe(400)
    expect((await cambiar(admin, edicion.id, 'INVENTADO')).status).toBe(400)
    expect((await cambiar(admin, 99999, 'FINALIZADA')).status).toBe(404)
  })

  it('no se puede cerrar con torneos abiertos', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)
    const torneo = await crearTorneo({ edicionId: edicion.id, anio: 2027, estado: EstadoTorneo.ABIERTO })

    const res = await cambiar(admin, edicion.id, 'FINALIZADA')
    expect(res.status).toBe(409)
    expect(res.body.error).toContain('abierto')

    await torneo.update({ estado: EstadoTorneo.CERRADO })
    expect((await cambiar(admin, edicion.id, 'FINALIZADA')).status).toBe(200)
  })

  it('reabrir una edicion cerrada es solo del SUPERADMIN', async () => {
    const { admin, superadmin } = await admins()
    const edicion = await crearEdicion(2027, { estado: EstadoEdicion.FINALIZADA })

    expect((await cambiar(admin, edicion.id, 'EN_CURSO')).status).toBe(403)
    const res = await cambiar(superadmin, edicion.id, 'EN_CURSO')
    expect(res.status).toBe(200)
    expect(res.body.edicion.estado).toBe('EN_CURSO')
  })

  it('no se puede reabrir una edicion si hay otra abierta', async () => {
    const { superadmin } = await admins()
    const vieja = await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })
    await crearEdicion(2027)

    const res = await cambiar(superadmin, vieja.id, 'EN_CURSO')

    expect(res.status).toBe(409)
    expect(res.body.error).toContain('2027')
  })
})

describe('una edicion cerrada bloquea sus torneos, inscripciones y resultados', () => {
  async function escenarioCerrado() {
    const { admin, superadmin, socio } = await admins()
    const edicion = await crearEdicion(2027)
    const torneo = await crearTorneo({ edicionId: edicion.id, anio: 2027 })
    const participacion = await crearParticipacion({ arquero: socio, torneo })
    await edicion.update({ estado: EstadoEdicion.FINALIZADA })
    return { admin, superadmin, socio, edicion, torneo, participacion }
  }

  it('bloquea cambios y baja de torneos y la creacion de torneos nuevos', async () => {
    const { admin, edicion, torneo } = await escenarioCerrado()

    const put = await request(app).put(`/api/torneos/${torneo.id}`).set('Cookie', cookieDe(admin)).send({ nombre: 'X' })
    expect(put.status).toBe(409)
    expect(put.body.error).toContain('cerrada')

    expect((await request(app).delete(`/api/torneos/${torneo.id}`).set('Cookie', cookieDe(admin))).status).toBe(409)

    const nuevo = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Nuevo', modalidad: '3D', fechaInicio: '2027-05-01', lugar: 'Club', anio: 2027, edicionId: edicion.id })
    expect(nuevo.status).toBe(409)
  })

  it('bloquea inscripciones, bajas de inscripcion y carga de resultados, tambien a los admin', async () => {
    const { admin, torneo, participacion } = await escenarioCerrado()
    const otro = await crearArquero()
    const categoria = await buscarCategoria(torneo.modalidad, otro.categoriaGeneral)

    const inscribir = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(admin))
      .send({ torneoId: torneo.id, arqueroId: otro.id, categoriaEspecificaId: categoria.id })
    expect(inscribir.status).toBe(409)

    expect((await request(app).delete(`/api/participaciones/${participacion.id}`).set('Cookie', cookieDe(admin))).status).toBe(409)

    const resultados = await request(app)
      .patch(`/api/participaciones/${torneo.id}/resultados`)
      .set('Cookie', cookieDe(admin))
      .send({ puntajes: [{ id: participacion.id, medalla: 'ORO' }] })
    expect(resultados.status).toBe(409)
  })

  it('al reabrir, vuelve a permitir los cambios', async () => {
    const { admin, superadmin, edicion, torneo } = await escenarioCerrado()

    await request(app).patch(`/api/ediciones/${edicion.id}/estado`).set('Cookie', cookieDe(superadmin)).send({ estado: 'EN_CURSO' })

    const put = await request(app).put(`/api/torneos/${torneo.id}`).set('Cookie', cookieDe(admin)).send({ nombre: 'Editado' })
    expect(put.status).toBe(200)
  })
})

describe('torneos vinculados a una edicion', () => {
  it('un torneo creado con edicionId toma el año de la edicion', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Fecha 1', modalidad: '3D', fechaInicio: '2027-05-01', lugar: 'Club', anio: 2027, esCopaCARPO: true, edicionId: edicion.id })

    expect(res.status).toBe(201)
    expect(res.body.torneo).toMatchObject({ edicionId: edicion.id, anio: 2027, esCopaCARPO: true })
  })

  it('si es de la Copa y existe la edicion de su año, se vincula sola', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Fecha 2', modalidad: '3D', fechaInicio: '2027-06-01', lugar: 'Club', anio: 2027, esCopaCARPO: true })

    expect(res.body.torneo.edicionId).toBe(edicion.id)
  })

  it('un torneo que no es de la Copa tambien pertenece a la edicion, pero no suma puntos', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Amistoso', modalidad: '3D', fechaInicio: '2027-07-01', lugar: 'Club', anio: 2027, esCopaCARPO: false })
    expect(res.body.torneo).toMatchObject({ edicionId: edicion.id, anio: 2027, esCopaCARPO: false })

    const arquero = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const amistoso = await Torneo.findByPk(res.body.torneo.id)
    await crearParticipacion({ arquero, torneo: amistoso!, puntosTotal: 8 })

    const tabla = await request(app).get('/api/participaciones/tabla-general/2027')
    expect(tabla.body.tablaGeneral).toEqual([])
    const torneos = await request(app).get('/api/ediciones/anio/2027')
    expect(torneos.body.edicion.torneos.map((t: any) => t.id)).toEqual([amistoso!.id])
  })

  it('rechaza una edicion inexistente o un año que no es el de la edicion', async () => {
    const { admin } = await admins()
    const edicion = await crearEdicion(2027)
    const base = { nombre: 'T', modalidad: '3D', fechaInicio: '2027-06-01', lugar: 'Club' }
    const post = (body: any) => request(app).post('/api/torneos/create').set('Cookie', cookieDe(admin)).send({ ...base, ...body })

    expect((await post({ anio: 2027, edicionId: 99999 })).status).toBe(400)
    expect((await post({ anio: 2030, edicionId: edicion.id })).status).toBe(400)
  })

  it('un torneo sin edicion (años anteriores o fuera de la Copa) sigue funcionando como antes', async () => {
    const { admin } = await admins()

    const res = await request(app)
      .post('/api/torneos/create')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Amistoso', modalidad: '3D', fechaInicio: '2025-06-01', lugar: 'Club', anio: 2025 })

    expect(res.status).toBe(201)
    expect(res.body.torneo.edicionId).toBeNull()
  })
})

describe('convivencia de la edicion 2026 con una edicion nueva', () => {
  it('cada año arma su tabla con sus torneos y no se mezclan', async () => {
    const e2026 = await crearEdicion(2026, { estado: EstadoEdicion.FINALIZADA })
    const e2027 = await crearEdicion(2027)
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const beto = await crearArquero({ nombre: 'Beto', apellido: 'Ruiz' })
    const t2026 = await crearTorneo({ edicionId: e2026.id, anio: 2026 })
    const t2027 = await crearTorneo({ edicionId: e2027.id, anio: 2027 })
    await crearParticipacion({ arquero: ana, torneo: t2026, puntosTotal: 5 })
    await crearParticipacion({ arquero: beto, torneo: t2027, puntosTotal: 3 })

    const g2026 = await request(app).get('/api/participaciones/tabla-general/2026')
    const g2027 = await request(app).get('/api/participaciones/tabla-general/2027')

    expect(g2026.body.tablaGeneral.map((f: any) => f.arquero)).toEqual(['Ana Paz'])
    expect(g2027.body.tablaGeneral.map((f: any) => f.arquero)).toEqual(['Beto Ruiz'])

    const c2027 = await request(app).get('/api/participaciones/tabla-categoria/2027/RECURVO')
    expect(c2027.body.senior.ranking.map((f: any) => f.arquero)).toEqual(['Beto Ruiz'])

    const torneos2027 = await request(app).get('/api/torneos/copa-carpo/2027')
    expect(torneos2027.body.torneos.map((t: any) => t.id)).toEqual([t2027.id])
  })

  it('los años sin edicion (anteriores a 2026) siguen saliendo por esCopaCARPO y anio', async () => {
    await crearEdicion(2026)
    const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
    const viejo = await crearTorneo({ anio: 2025 })
    await crearParticipacion({ arquero: ana, torneo: viejo, puntosTotal: 4 })

    const res = await request(app).get('/api/participaciones/tabla-general/2025')

    expect(res.body.tablaGeneral).toEqual([expect.objectContaining({ arquero: 'Ana Paz', puntosTotal: 4 })])
  })
})

describe('registro de cambios de las ediciones', () => {
  it('registra creacion, actualizacion, cambio de estado, cierre y reapertura', async () => {
    const { admin, superadmin } = await admins()
    const crear = await request(app).post('/api/ediciones').set('Cookie', cookieDe(admin)).send({ anio: 2027 })
    const id = crear.body.edicion.id

    await request(app).put(`/api/ediciones/${id}`).set('Cookie', cookieDe(admin)).send({ nombre: 'Renombrada' })
    await request(app).patch(`/api/ediciones/${id}/estado`).set('Cookie', cookieDe(admin)).send({ estado: 'FINALIZADA' })
    await request(app).patch(`/api/ediciones/${id}/estado`).set('Cookie', cookieDe(superadmin)).send({ estado: 'EN_CURSO' })

    const res = await request(app).get(`/api/ediciones/registro?entidadId=${id}`).set('Cookie', cookieDe(superadmin))

    expect(res.status).toBe(200)
    expect(res.body.registros.map((r: any) => r.accion).reverse()).toEqual([
      'EDICION_CREADA',
      'EDICION_ACTUALIZADA',
      'EDICION_CERRADA',
      'EDICION_REABIERTA'
    ])
    const cierre = res.body.registros.find((r: any) => r.accion === 'EDICION_CERRADA')
    expect(cierre).toMatchObject({ usuarioId: admin.id, valorAnterior: { estado: 'EN_CURSO' }, valorNuevo: { estado: 'FINALIZADA' } })
    expect(await RegistroCambio.count()).toBe(4)
  })

  it('solo el SUPERADMIN consulta el registro', async () => {
    const { admin } = await admins()

    expect((await request(app).get('/api/ediciones/registro')).status).toBe(401)
    expect((await request(app).get('/api/ediciones/registro').set('Cookie', cookieDe(admin))).status).toBe(403)
  })
})
