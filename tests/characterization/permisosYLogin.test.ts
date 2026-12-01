import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import { crearArquero, crearTorneo, PASSWORD_DE_PRUEBA } from '../helpers/factories'

beforeEach(limpiarBase)
afterAll(cerrarBase)

describe('login por cookie', () => {
  it('con credenciales validas responde 200, datos del usuario y cookie httpOnly', async () => {
    const arquero = await crearArquero({ rol: 'ADMIN' })

    const res = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: PASSWORD_DE_PRUEBA })

    expect(res.status).toBe(200)
    expect(res.body.message).toBe('Login exitoso')
    expect(res.body.usuario).toEqual({
      id: arquero.id,
      nombre: arquero.nombre,
      email: arquero.email,
      rol: 'ADMIN'
    })
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? [])
    const token = cookies.find(c => c.startsWith('token='))
    expect(token).toBeDefined()
    expect(token).toContain('HttpOnly')
    expect(token).toContain('SameSite=Lax')
  })

  it('la cookie recibida sirve para consultar /me', async () => {
    const arquero = await crearArquero()
    const login = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: PASSWORD_DE_PRUEBA })
    const cookie = ([] as string[]).concat(login.headers['set-cookie'])[0].split(';')[0]

    const res = await request(app).get('/api/arqueros/me').set('Cookie', cookie)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: arquero.id, email: arquero.email, rol: 'USER' })
    expect(res.body.password).toBeUndefined()
  })

  it('contrasenia incorrecta y email desconocido dan el mismo 401', async () => {
    const arquero = await crearArquero()

    const clave = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: 'otra-clave' })
    const email = await request(app)
      .post('/api/arqueros/login')
      .send({ email: 'nadie@test.com', password: PASSWORD_DE_PRUEBA })

    expect(clave.status).toBe(401)
    expect(email.status).toBe(401)
    expect(clave.body).toEqual({ error: 'Credenciales inválidas' })
    expect(email.body).toEqual({ error: 'Credenciales inválidas' })
  })

  it('una cuenta desactivada responde 403', async () => {
    const arquero = await crearArquero({ isActive: false })

    const res = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: PASSWORD_DE_PRUEBA })

    expect(res.status).toBe(403)
  })

  it('valida el cuerpo del login (400)', async () => {
    const res = await request(app).post('/api/arqueros/login').send({ email: 'no-es-email' })

    expect(res.status).toBe(400)
  })

  it('/me sin cookie o con cookie invalida responde 401', async () => {
    const sin = await request(app).get('/api/arqueros/me')
    const mala = await request(app).get('/api/arqueros/me').set('Cookie', 'token=basura')

    expect(sin.status).toBe(401)
    expect(sin.body.error).toBe('Token no proporcionado')
    expect(mala.status).toBe(401)
    expect(mala.body.error).toBe('Token inválido o expirado')
  })

  it('logout responde 200 y limpia la cookie', async () => {
    const res = await request(app).post('/api/arqueros/logout')

    expect(res.status).toBe(200)
    expect(res.body.message).toBe('Logout exitoso')
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? [])
    expect(cookies.some(c => c.startsWith('token=;'))).toBe(true)
  })
})

describe('permisos por rol', () => {
  // [descripcion, metodo, funcion que arma la ruta]
  const rutasDeAdmin: Array<[string, 'get' | 'delete' | 'patch' | 'post', () => Promise<string>]> = [
    ['GET detalle completo de arquero', 'get', async () => `/api/arqueros/${(await crearArquero()).id}/completo`],
    ['DELETE arquero', 'delete', async () => `/api/arqueros/${(await crearArquero()).id}`],
    ['PATCH carga de resultados', 'patch', async () => `/api/participaciones/${(await crearTorneo()).id}/resultados`],
    ['POST crear torneo', 'post', async () => '/api/torneos/create'],
    ['DELETE torneo', 'delete', async () => `/api/torneos/${(await crearTorneo()).id}`]
  ]

  it.each(rutasDeAdmin)('%s: visitante recibe 401', async (_nombre, metodo, ruta) => {
    const res = await request(app)[metodo](await ruta()).send({})

    expect(res.status).toBe(401)
  })

  it.each(rutasDeAdmin)('%s: un USER recibe 403', async (_nombre, metodo, ruta) => {
    const user = await crearArquero({ rol: 'USER' })

    const res = await request(app)[metodo](await ruta()).set('Cookie', cookieDe(user)).send({})

    expect(res.status).toBe(403)
    expect(res.body.error).toBe('No tienes permisos para realizar esta acción')
  })

  it.each(rutasDeAdmin)('%s: ADMIN y SUPERADMIN pasan el control de permisos', async (_nombre, metodo, ruta) => {
    for (const rol of ['ADMIN', 'SUPERADMIN']) {
      const persona = await crearArquero({ rol })

      const res = await request(app)[metodo](await ruta()).set('Cookie', cookieDe(persona)).send({})

      expect([401, 403]).not.toContain(res.status)
    }
  })

  it('el detalle completo devuelve los datos sensibles sin la contrasenia', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero({ dni: 31111111 })

    const res = await request(app)
      .get(`/api/arqueros/${socio.id}/completo`)
      .set('Cookie', cookieDe(admin))

    expect(res.status).toBe(200)
    expect(res.body.arquero).toMatchObject({ id: socio.id, dni: 31111111, email: socio.email })
    expect(res.body.arquero.password).toBeUndefined()
  })

  it('el listado publico y el detalle simple no exigen sesion', async () => {
    const socio = await crearArquero()

    const lista = await request(app).get('/api/arqueros')
    const detalle = await request(app).get(`/api/arqueros/${socio.id}`)

    expect(lista.status).toBe(200)
    expect(detalle.status).toBe(200)
  })

  it('las inscripciones exigen sesion pero no rol de admin', async () => {
    const user = await crearArquero()
    const visitante = await request(app).post('/api/participaciones').send({})
    const logueado = await request(app).post('/api/participaciones').set('Cookie', cookieDe(user)).send({})

    expect(visitante.status).toBe(401)
    expect(logueado.status).toBe(400) // pasa la sesion y cae en la validacion del cuerpo
  })
})
