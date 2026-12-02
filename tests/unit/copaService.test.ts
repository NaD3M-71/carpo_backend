import { CopaService } from '../../src/services/CopaService'
import { Medalla } from '../../src/models/Participacion'
import { REGLAS_PUNTAJE } from '../../src/services/reglasPuntaje'

describe('CopaService.calcularPuntos', () => {
  it('solo participar vale 1 punto', () => {
    expect(CopaService.calcularPuntos({})).toEqual({ puntosBase: 1, puntosTotal: 1 })
  })

  it('las medallas suman 3, 2 y 1', () => {
    expect(CopaService.calcularPuntos({ medalla: Medalla.ORO }).puntosBase).toBe(4)
    expect(CopaService.calcularPuntos({ medalla: Medalla.PLATA }).puntosBase).toBe(3)
    expect(CopaService.calcularPuntos({ medalla: Medalla.BRONCE }).puntosBase).toBe(2)
  })

  it('la mejor clasificacion suma 1 y se acumula con la medalla', () => {
    expect(CopaService.calcularPuntos({ esMejorClasificacion: true }).puntosBase).toBe(2)
    expect(
      CopaService.calcularPuntos({ medalla: Medalla.ORO, esMejorClasificacion: true }).puntosBase
    ).toBe(5)
  })

  it('los puntos extra suman al total pero no a la base', () => {
    expect(CopaService.calcularPuntos({ medalla: Medalla.PLATA, puntosExtra: 2.5 })).toEqual({
      puntosBase: 3,
      puntosTotal: 5.5
    })
  })

  it('acepta puntos extra negativos (ajuste del admin)', () => {
    expect(CopaService.calcularPuntos({ puntosExtra: -1 })).toEqual({ puntosBase: 1, puntosTotal: 0 })
  })

  it('trata null como ausente', () => {
    expect(
      CopaService.calcularPuntos({ medalla: null, esMejorClasificacion: null, puntosExtra: null })
    ).toEqual({ puntosBase: 1, puntosTotal: 1 })
  })
})

// Si estas reglas cambian, este test falla a proposito: cambiarlas altera el
// puntaje de todas las ediciones y tiene que ser una decision consciente
// (por ejemplo, un cambio de reglamento de FATARCO). Ver docs/puntaje.md.
describe('REGLAS_PUNTAJE', () => {
  it('fija las reglas vigentes de la Copa CARPO', () => {
    expect(REGLAS_PUNTAJE).toEqual({
      porParticipar: 1,
      porMedalla: { ORO: 3, PLATA: 2, BRONCE: 1 },
      porMejorClasificacion: 1
    })
  })

  it('calcularPuntos da lo que dicen las reglas para todas las combinaciones', () => {
    const medallas = [null, Medalla.ORO, Medalla.PLATA, Medalla.BRONCE]
    for (const medalla of medallas) {
      for (const esMejorClasificacion of [false, true]) {
        const esperado =
          REGLAS_PUNTAJE.porParticipar +
          (medalla ? REGLAS_PUNTAJE.porMedalla[medalla] : 0) +
          (esMejorClasificacion ? REGLAS_PUNTAJE.porMejorClasificacion : 0)
        expect(CopaService.calcularPuntos({ medalla, esMejorClasificacion }).puntosBase).toBe(esperado)
      }
    }
  })
})
