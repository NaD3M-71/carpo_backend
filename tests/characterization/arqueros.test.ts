import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import { crearArquero, crearTorneo, crearParticipacion } from '../helpers/factories'
import { Arquero } from '../../src/models/Arquero'

beforeEach(limpiarBase)
afterAll(cerrarBase)

const datosRegistro = (overrides: Record<string, unknown> = {}) => ({
  nombre: 'Ana',
  apellido: 'Gomez',
  email: 'ana@test.com',
  password: 'Clave123',
  tipoArco: 'RECURVO',
  lateralidad: 'DIESTRO',
  categoriaGeneral: 'SENIOR',
  sexo: 'FEMENINO',
  dni: 40111222,
  telefono: '2804111222',
  ...overrides
})

describe('registro', () => {
  it('crea el arquero y no devuelve password ni token', async () => {
    const res = await request(app).post('/api/arqueros/register').send(datosRegistro())

    expect(res.status).toBe(201)
    expect(res.body.message).toBe('Arquero registrado exitosamente')
    expect(res.body.arquero.email).toBe('ana@test.com')
    expect(res.body.arquero.password).toBeUndefined()
    expect(res.body.arquero.token).toBeUndefined()
  })

  it('rechaza email y DNI repetidos con 409', async () => {
    await request(app).post('/api/arqueros/register').send(datosRegistro())

    const emailRepetido = await request(app)
      .post('/api/arqueros/register')
      .send(datosRegistro({ dni: 40999999 }))
    expect(emailRepetido.status).toBe(409)
    expect(emailRepetido.body.error).toBe('El email ya está registrado')

    const dniRepetido = await request(app)
      .post('/api/arqueros/register')
      .send(datosRegistro({ email: 'otra@test.com' }))
    expect(dniRepetido.status).toBe(409)
    expect(dniRepetido.body.error).toBe('El DNI ya está registrado')
  })

  it('sin telefono responde 400 (el modelo lo exige)', async () => {
    const { telefono: _, ...sinTelefono } = datosRegistro()

    const res = await request(app).post('/api/arqueros/register').send(sinTelefono)

    expect(res.status).toBe(400)
  })

  it('sanitiza el HTML de la biografia', async () => {
    const res = await request(app)
      .post('/api/arqueros/register')
      .send(datosRegistro({ bio: '<p>Hola</p><script>alert(1)</script>' }))

    expect(res.status).toBe(201)
    expect(res.body.arquero.bio).not.toContain('<script>')
  })
})

describe('consulta publica y listado', () => {
  it('el detalle publico no expone datos personales', async () => {
    const arquero = await crearArquero()

    const res = await request(app).get(`/api/arqueros/${arquero.id}`)

    expect(res.status).toBe(200)
    expect(res.body.arquero.nombre).toBe(arquero.nombre)
    expect(res.body.arquero.email).toBeUndefined()
    expect(res.body.arquero.dni).toBeUndefined()
    expect(res.body.arquero.telefono).toBeUndefined()
  })

  it('un arquero inactivo o inexistente responde 404 en el detalle publico', async () => {
    const inactivo = await crearArquero({ isActive: false })

    expect((await request(app).get(`/api/arqueros/${inactivo.id}`)).status).toBe(404)
    expect((await request(app).get('/api/arqueros/999999')).status).toBe(404)
  })

  it('el listado trae solo activos, ordenados por apellido, y filtra por busqueda', async () => {
    await crearArquero({ nombre: 'Beto', apellido: 'Zeta' })
    await crearArquero({ nombre: 'Carla', apellido: 'Alfa' })
    await crearArquero({ nombre: 'Dani', apellido: 'Baja', isActive: false })

    const todos = await request(app).get('/api/arqueros')
    expect(todos.status).toBe(200)
    expect(todos.body.total).toBe(2)
    expect(todos.body.totalPages).toBe(1)
    expect(todos.body.arqueros.map((a: any) => a.apellido)).toEqual(['Alfa', 'Zeta'])
    expect(Object.keys(todos.body.arqueros[0]).sort()).toEqual(['apellido', 'id', 'nombre'])

    const filtrado = await request(app).get('/api/arqueros').query({ search: 'carl' })
    expect(filtrado.body.total).toBe(1)
    expect(filtrado.body.arqueros[0].nombre).toBe('Carla')
  })

  it('el detalle completo es solo para ADMIN y no incluye password ni token', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero({ rol: 'USER' })

    const comoUser = await request(app)
      .get(`/api/arqueros/${admin.id}/completo`)
      .set('Cookie', cookieDe(socio))
    expect(comoUser.status).toBe(403)

    const comoAdmin = await request(app)
      .get(`/api/arqueros/${socio.id}/completo`)
      .set('Cookie', cookieDe(admin))
    expect(comoAdmin.status).toBe(200)
    expect(comoAdmin.body.arquero.email).toBe(socio.email)
    expect(comoAdmin.body.arquero.password).toBeUndefined()
    expect(comoAdmin.body.arquero.token).toBeUndefined()
  })
})

describe('edicion', () => {
  it('el propio perfil solo cambia los campos permitidos', async () => {
    const socio = await crearArquero({ rol: 'USER' })

    const res = await request(app)
      .put('/api/arqueros/me')
      .set('Cookie', cookieDe(socio))
      .send({ nombre: 'Cambiado', rol: 'SUPERADMIN', email: 'hack@test.com' })

    expect(res.status).toBe(200)
    expect(res.body.arquero.nombre).toBe('Cambiado')
    expect(res.body.arquero.password).toBeUndefined()
    await socio.reload()
    expect(socio.rol).toBe('USER')
    expect(socio.email).not.toBe('hack@test.com')
  })

  it('un admin edita a otro arquero y la respuesta no trae datos sensibles', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero()

    const res = await request(app)
      .put(`/api/arqueros/${socio.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'Editado', isActive: false })

    expect(res.status).toBe(200)
    expect(res.body.arquero.nombre).toBe('Editado')
    expect(res.body.arquero.isActive).toBe(false)
    expect(res.body.arquero.password).toBeUndefined()
    expect(res.body.arquero.token).toBeUndefined()
  })

  it('no permite pisar el email de otro arquero (409) y responde 404 si no existe', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const a = await crearArquero()
    const b = await crearArquero()

    const repetido = await request(app)
      .put(`/api/arqueros/${a.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ email: b.email })
    expect(repetido.status).toBe(409)

    const noExiste = await request(app)
      .put('/api/arqueros/999999')
      .set('Cookie', cookieDe(admin))
      .send({ nombre: 'X' })
    expect(noExiste.status).toBe(404)
  })

  it('un admin elimina un arquero; si no existe responde 404', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero()

    const ok = await request(app)
      .delete(`/api/arqueros/${socio.id}`)
      .set('Cookie', cookieDe(admin))
    expect(ok.status).toBe(200)
    expect(ok.body.message).toBe('Arquero eliminado exitosamente')

    const otraVez = await request(app)
      .delete(`/api/arqueros/${socio.id}`)
      .set('Cookie', cookieDe(admin))
    expect(otraVez.status).toBe(404)
  })

  it('no elimina un arquero con participaciones: responde 409 y se lo desactiva', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero()
    const torneo = await crearTorneo()
    await crearParticipacion({ arquero: socio, torneo })

    const res = await request(app)
      .delete(`/api/arqueros/${socio.id}`)
      .set('Cookie', cookieDe(admin))
    expect(res.status).toBe(409)
    expect(res.body.error).toContain('isActive = false')
    expect(await Arquero.findByPk(socio.id)).not.toBeNull()

    const desactivado = await request(app)
      .put(`/api/arqueros/${socio.id}`)
      .set('Cookie', cookieDe(admin))
      .send({ isActive: false })
    expect(desactivado.status).toBe(200)
    expect((await Arquero.findByPk(socio.id))?.isActive).toBe(false)
  })
})
