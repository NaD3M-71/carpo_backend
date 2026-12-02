import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { cookieDe } from '../helpers/auth'
import {
  crearArquero,
  crearTorneo,
  crearParticipacion,
  buscarCategoria
} from '../helpers/factories'
import { Participacion } from '../../src/models/Participacion'
import { CategoriaGeneral } from '../../src/models/Arquero'
import { ModalidadTorneo, EstadoTorneo } from '../../src/models/Torneo'

beforeEach(limpiarBase)
afterAll(cerrarBase)

describe('POST /api/participaciones (inscripcion)', () => {
  it('sin sesion responde 401', async () => {
    const res = await request(app).post('/api/participaciones').send({})

    expect(res.status).toBe(401)
  })

  it('inscribe a un socio y toma tipo de arco y sexo del arquero', async () => {
    const arquero = await crearArquero({ tipoArco: 'COMPUESTO', sexo: 'FEMENINO' })
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(arquero))
      .send({ torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: categoria.id })

    expect(res.status).toBe(201)
    expect(res.body.message).toBe('Inscripción exitosa')
    expect(res.body.participacion).toMatchObject({
      arqueroId: arquero.id,
      torneoId: torneo.id,
      categoriaEspecificaId: categoria.id,
      tipoArco: 'COMPUESTO',
      sexo: 'FEMENINO',
      esInvitado: false
    })
  })

  it('respeta tipoArco y sexo enviados en el cuerpo', async () => {
    const arquero = await crearArquero({ tipoArco: 'RECURVO', sexo: 'MASCULINO' })
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(arquero))
      .send({
        torneoId: torneo.id,
        arqueroId: arquero.id,
        categoriaEspecificaId: categoria.id,
        tipoArco: 'LONGBOW',
        sexo: 'FEMENINO'
      })

    expect(res.status).toBe(201)
    expect(res.body.participacion).toMatchObject({ tipoArco: 'LONGBOW', sexo: 'FEMENINO' })
  })

  it('el mismo arquero no puede inscribirse dos veces al mismo torneo (409)', async () => {
    const arquero = await crearArquero()
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)
    const cuerpo = { torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: categoria.id }

    await request(app).post('/api/participaciones').set('Cookie', cookieDe(arquero)).send(cuerpo)
    const segunda = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(arquero))
      .send(cuerpo)

    expect(segunda.status).toBe(409)
    expect(segunda.body.error).toBe('El arquero ya está inscrito en este torneo')
    expect(await Participacion.count({ where: { arqueroId: arquero.id } })).toBe(1)
  })

  it('el mismo arquero si puede inscribirse a torneos distintos', async () => {
    const arquero = await crearArquero()
    const t1 = await crearTorneo()
    const t2 = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    for (const torneo of [t1, t2]) {
      const res = await request(app)
        .post('/api/participaciones')
        .set('Cookie', cookieDe(arquero))
        .send({ torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: categoria.id })
      expect(res.status).toBe(201)
    }
  })

  it('responde 404 si el torneo, la categoria o el arquero no existen', async () => {
    const arquero = await crearArquero()
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)
    const admin = await crearArquero({ rol: 'ADMIN' })
    const cookie = cookieDe(arquero)

    const sinTorneo = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookie)
      .send({ torneoId: 99999, arqueroId: arquero.id, categoriaEspecificaId: categoria.id })
    const sinCategoria = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookie)
      .send({ torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: 99999 })
    const sinArquero = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(admin))
      .send({ torneoId: torneo.id, arqueroId: 99999, categoriaEspecificaId: categoria.id })

    expect(sinTorneo.status).toBe(404)
    expect(sinTorneo.body.error).toBe('Torneo no encontrado')
    expect(sinCategoria.status).toBe(404)
    expect(sinCategoria.body.error).toBe('Categoría no encontrada')
    expect(sinArquero.status).toBe(404)
    expect(sinArquero.body.error).toBe('Arquero no encontrado')
  })

  it('no permite inscribirse a un torneo cerrado (400)', async () => {
    const arquero = await crearArquero()
    const torneo = await crearTorneo({ estado: EstadoTorneo.CERRADO })
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(arquero))
      .send({ torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: categoria.id })

    expect(res.status).toBe(400)
    expect(await Participacion.count()).toBe(0)
  })

  it('la categoria debe corresponder a la modalidad del torneo (400)', async () => {
    const arquero = await crearArquero()
    const torneo = await crearTorneo({ modalidad: ModalidadTorneo.TRES_D })
    const categoriaDeCampo = await buscarCategoria(ModalidadTorneo.CAMPO, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(arquero))
      .send({ torneoId: torneo.id, arqueroId: arquero.id, categoriaEspecificaId: categoriaDeCampo.id })

    expect(res.status).toBe(400)
    expect(res.body.error).toContain('no corresponde a la modalidad del torneo')
  })

  it('un socio no puede inscribir a otro arquero (403) y no se crea la participacion', async () => {
    const quienInscribe = await crearArquero()
    const otro = await crearArquero()
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(quienInscribe))
      .send({ torneoId: torneo.id, arqueroId: otro.id, categoriaEspecificaId: categoria.id })

    expect(res.status).toBe(403)
    expect(await Participacion.count()).toBe(0)
  })

  it('un admin puede inscribir a otro arquero', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const otro = await crearArquero()
    const torneo = await crearTorneo()
    const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

    const res = await request(app)
      .post('/api/participaciones')
      .set('Cookie', cookieDe(admin))
      .send({ torneoId: torneo.id, arqueroId: otro.id, categoriaEspecificaId: categoria.id })

    expect(res.status).toBe(201)
    expect(res.body.participacion.arqueroId).toBe(otro.id)
  })

  describe('invitados', () => {
    const cuerpoInvitado = (torneoId: number, categoriaEspecificaId: number) => ({
      torneoId,
      categoriaEspecificaId,
      esInvitado: true,
      invitadoNombre: 'Pedro',
      invitadoApellido: 'Gomez',
      tipoArco: 'RECURVO',
      sexo: 'MASCULINO'
    })

    it('un socio no puede inscribir invitados (403)', async () => {
      const socio = await crearArquero()
      const torneo = await crearTorneo()
      const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

      const res = await request(app)
        .post('/api/participaciones')
        .set('Cookie', cookieDe(socio))
        .send(cuerpoInvitado(torneo.id, categoria.id))

      expect(res.status).toBe(403)
      expect(await Participacion.count()).toBe(0)
    })

    it('inscribe a un invitado sin arqueroId', async () => {
      const socio = await crearArquero({ rol: 'ADMIN' })
      const torneo = await crearTorneo()
      const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

      const res = await request(app)
        .post('/api/participaciones')
        .set('Cookie', cookieDe(socio))
        .send(cuerpoInvitado(torneo.id, categoria.id))

      expect(res.status).toBe(201)
      expect(res.body.participacion).toMatchObject({
        arqueroId: null,
        esInvitado: true,
        invitadoNombre: 'Pedro',
        invitadoApellido: 'Gomez'
      })
    })

    it('permite varios invitados con el mismo nombre en un torneo (no hay unicidad)', async () => {
      const socio = await crearArquero({ rol: 'ADMIN' })
      const torneo = await crearTorneo()
      const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

      for (let i = 0; i < 2; i++) {
        const res = await request(app)
          .post('/api/participaciones')
          .set('Cookie', cookieDe(socio))
          .send(cuerpoInvitado(torneo.id, categoria.id))
        expect(res.status).toBe(201)
      }
      expect(await Participacion.count({ where: { esInvitado: true } })).toBe(2)
    })

    it('rechaza un invitado con arqueroId y un invitado sin nombre (400 de validacion)', async () => {
      const socio = await crearArquero({ rol: 'ADMIN' })
      const torneo = await crearTorneo()
      const categoria = await buscarCategoria(ModalidadTorneo.TRES_D, CategoriaGeneral.SENIOR)

      const conArquero = await request(app)
        .post('/api/participaciones')
        .set('Cookie', cookieDe(socio))
        .send({ ...cuerpoInvitado(torneo.id, categoria.id), arqueroId: socio.id })
      const sinNombre = await request(app)
        .post('/api/participaciones')
        .set('Cookie', cookieDe(socio))
        .send({ ...cuerpoInvitado(torneo.id, categoria.id), invitadoNombre: '' })

      expect(conArquero.status).toBe(400)
      expect(sinNombre.status).toBe(400)
    })
  })
})

describe('DELETE /api/participaciones/:id (desinscripcion)', () => {
  it('sin sesion responde 401', async () => {
    const res = await request(app).delete('/api/participaciones/1')

    expect(res.status).toBe(401)
  })

  it('elimina la participacion', async () => {
    const arquero = await crearArquero()
    const torneo = await crearTorneo()
    const participacion = await crearParticipacion({ arquero, torneo })

    const res = await request(app)
      .delete(`/api/participaciones/${participacion.id}`)
      .set('Cookie', cookieDe(arquero))

    expect(res.status).toBe(200)
    expect(res.body.message).toBe('Desinscripción exitosa')
    expect(await Participacion.findByPk(participacion.id)).toBeNull()
  })

  it('responde 404 si la participacion no existe', async () => {
    const arquero = await crearArquero()

    const res = await request(app)
      .delete('/api/participaciones/99999')
      .set('Cookie', cookieDe(arquero))

    expect(res.status).toBe(404)
    expect(res.body.error).toBe('Participación no encontrada')
  })

  it('un socio no puede desinscribir la participacion de otro (403)', async () => {
    const duenio = await crearArquero()
    const otro = await crearArquero()
    const torneo = await crearTorneo()
    const participacion = await crearParticipacion({ arquero: duenio, torneo })

    const res = await request(app)
      .delete(`/api/participaciones/${participacion.id}`)
      .set('Cookie', cookieDe(otro))

    expect(res.status).toBe(403)
    expect(await Participacion.findByPk(participacion.id)).not.toBeNull()
  })

  it('un admin puede desinscribir la participacion de cualquiera', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const duenio = await crearArquero()
    const torneo = await crearTorneo()
    const participacion = await crearParticipacion({ arquero: duenio, torneo })

    const res = await request(app)
      .delete(`/api/participaciones/${participacion.id}`)
      .set('Cookie', cookieDe(admin))

    expect(res.status).toBe(200)
    expect(await Participacion.findByPk(participacion.id)).toBeNull()
  })

  it('un socio no puede desinscribirse de un torneo cerrado, un admin si', async () => {
    const admin = await crearArquero({ rol: 'ADMIN' })
    const socio = await crearArquero()
    const torneo = await crearTorneo({ estado: EstadoTorneo.CERRADO })
    const participacion = await crearParticipacion({ arquero: socio, torneo })

    const comoSocio = await request(app)
      .delete(`/api/participaciones/${participacion.id}`)
      .set('Cookie', cookieDe(socio))
    expect(comoSocio.status).toBe(403)

    const comoAdmin = await request(app)
      .delete(`/api/participaciones/${participacion.id}`)
      .set('Cookie', cookieDe(admin))
    expect(comoAdmin.status).toBe(200)
  })

  it('un socio no puede desinscribir a un invitado (403)', async () => {
    const socio = await crearArquero()
    const torneo = await crearTorneo()
    const invitado = await crearParticipacion({
      arquero: socio,
      torneo,
      arqueroId: null,
      esInvitado: true,
      invitadoNombre: 'Pedro',
      invitadoApellido: 'Gomez'
    })

    const res = await request(app)
      .delete(`/api/participaciones/${invitado.id}`)
      .set('Cookie', cookieDe(socio))

    expect(res.status).toBe(403)
  })

  it('rechaza un id no numerico', async () => {
    const arquero = await crearArquero()

    const res = await request(app)
      .delete('/api/participaciones/abc')
      .set('Cookie', cookieDe(arquero))

    expect(res.status).toBe(400)
  })
})
