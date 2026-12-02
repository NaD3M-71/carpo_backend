import request from 'supertest'
import app from '../../src/app'
import { limpiarBase, cerrarBase } from '../helpers/db'
import { crearArquero, PASSWORD_DE_PRUEBA } from '../helpers/factories'
import { sendResetPasswordMail } from '../../src/utils/sendResetPasswordMail'

jest.mock('../../src/utils/sendResetPasswordMail')
const mailMock = sendResetPasswordMail as jest.MockedFunction<typeof sendResetPasswordMail>

beforeEach(async () => {
  await limpiarBase()
  mailMock.mockReset()
  mailMock.mockResolvedValue(undefined as never)
})
afterAll(cerrarBase)

describe('recuperar y restablecer contraseña', () => {
  it('un email inexistente responde 200 igual y no manda mail', async () => {
    const res = await request(app)
      .post('/api/arqueros/recuperar-password')
      .send({ email: 'nadie@test.com' })

    expect(res.status).toBe(200)
    expect(res.body.message).toContain('nadie@test.com')
    expect(mailMock).not.toHaveBeenCalled()
  })

  it('flujo completo: pedir el mail, restablecer con el token y entrar con la clave nueva', async () => {
    const arquero = await crearArquero()

    const pedido = await request(app)
      .post('/api/arqueros/recuperar-password')
      .send({ email: arquero.email })
    expect(pedido.status).toBe(200)
    expect(mailMock).toHaveBeenCalledTimes(1)

    const { to, resetLink } = mailMock.mock.calls[0][0]
    expect(to).toBe(arquero.email)
    const token = resetLink.split('/reset-password/')[1]

    const cambio = await request(app)
      .post(`/api/arqueros/restablecer-password/${token}`)
      .send({ newPassword: 'ClaveNueva456' })
    expect(cambio.status).toBe(200)
    expect(cambio.body.message).toBe('Contraseña restablecida exitosamente')

    const conClaveVieja = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: PASSWORD_DE_PRUEBA })
    expect(conClaveVieja.status).toBe(401)

    const conClaveNueva = await request(app)
      .post('/api/arqueros/login')
      .send({ email: arquero.email, password: 'ClaveNueva456' })
    expect(conClaveNueva.status).toBe(200)

    // el token es de un solo uso
    const reuso = await request(app)
      .post(`/api/arqueros/restablecer-password/${token}`)
      .send({ newPassword: 'OtraClave789' })
    expect(reuso.status).toBe(400)
  })

  it('un token inventado responde 400', async () => {
    const res = await request(app)
      .post('/api/arqueros/restablecer-password/token-que-no-existe')
      .send({ newPassword: 'ClaveNueva456' })

    expect(res.status).toBe(400)
    expect(res.body.message).toBe('Token inválido o expirado')
  })

  it('si falla el envio del mail responde 200 igual y no deja el token guardado', async () => {
    const arquero = await crearArquero()
    mailMock.mockRejectedValue(new Error('smtp caido'))
    jest.spyOn(console, 'error').mockImplementation(() => undefined)

    const res = await request(app)
      .post('/api/arqueros/recuperar-password')
      .send({ email: arquero.email })

    expect(res.status).toBe(200)
    await arquero.reload()
    expect(arquero.token).toBeNull()
  })
})
