import { Arquero } from '../../src/models/Arquero'
import { generateToken } from '../../src/utils/jwt'

// Valor del header Cookie para un arquero, sin pasar por el login
export function cookieDe(arquero: Arquero): string {
  const token = generateToken({ id: arquero.id, email: arquero.email, rol: arquero.rol })
  return `token=${token}`
}
