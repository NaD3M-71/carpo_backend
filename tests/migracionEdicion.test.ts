import { limpiarBase, cerrarBase } from './helpers/db'
import { crearArquero, crearTorneo, crearParticipacion } from './helpers/factories'
import { MigracionEdicionService } from '../src/services/MigracionEdicionService'
import { CopaService } from '../src/services/CopaService'
import { Copa } from '../src/models/Copa'
import { Edicion, EstadoEdicion } from '../src/models/Edicion'
import { Torneo, EstadoTorneo } from '../src/models/Torneo'

beforeEach(limpiarBase)
afterAll(cerrarBase)

// Copa 2026 con dos torneos y dos arqueros, mas un torneo de 2025 y uno que no es de la Copa.
async function armarDatos() {
  const ana = await crearArquero({ nombre: 'Ana', apellido: 'Paz' })
  const beto = await crearArquero({ nombre: 'Beto', apellido: 'Ruiz' })
  const t1 = await crearTorneo({ esCopaCARPO: true, anio: 2026, estado: EstadoTorneo.CERRADO })
  const t2 = await crearTorneo({ esCopaCARPO: true, anio: 2026, estado: EstadoTorneo.CERRADO })
  const viejo = await crearTorneo({ esCopaCARPO: true, anio: 2025, estado: EstadoTorneo.CERRADO })
  const amistoso = await crearTorneo({ esCopaCARPO: false, anio: 2026, estado: EstadoTorneo.CERRADO })

  await crearParticipacion({ arquero: ana, torneo: t1, puntosTotal: 4 })
  await crearParticipacion({ arquero: ana, torneo: t2, puntosTotal: 2.5 })
  await crearParticipacion({ arquero: beto, torneo: t1, puntosTotal: 3 })
  await crearParticipacion({ arquero: ana, torneo: viejo, puntosTotal: 9 })
  await crearParticipacion({ arquero: beto, torneo: amistoso, puntosTotal: 7 })
  return { ana, beto, t1, t2, viejo, amistoso }
}

describe('MigracionEdicionService.migrar', () => {
  it('crea la Copa y la edicion finalizada y asigna solo los torneos de la Copa de ese año', async () => {
    const { t1, t2, viejo, amistoso } = await armarDatos()

    const r = await MigracionEdicionService.migrar({ anio: 2026 })

    expect(r).toMatchObject({ copaCreada: true, edicionCreada: true, torneosAsignados: 2, torneosAbiertos: 0, simulado: false })
    expect(r.antes).toEqual(r.despues)
    expect(r.despues).toMatchObject({ torneos: 2, participaciones: 3, sumaPuntos: 9.5 })

    const edicion = await Edicion.findOne({ where: { anio: 2026 } })
    expect(edicion?.estado).toBe(EstadoEdicion.FINALIZADA)
    expect(edicion?.nombre).toBe('Copa CARPO 2026')

    expect((await Torneo.findByPk(t1.id))?.edicionId).toBe(edicion?.id)
    expect((await Torneo.findByPk(t2.id))?.edicionId).toBe(edicion?.id)
    expect((await Torneo.findByPk(viejo.id))?.edicionId).toBeNull()
    expect((await Torneo.findByPk(amistoso.id))?.edicionId).toBeNull()
  })

  it('es idempotente: correrla de nuevo no duplica ni cambia nada', async () => {
    await armarDatos()
    await MigracionEdicionService.migrar({ anio: 2026 })

    const segunda = await MigracionEdicionService.migrar({ anio: 2026 })

    expect(segunda).toMatchObject({ copaCreada: false, edicionCreada: false, torneosAsignados: 0 })
    expect(await Copa.count()).toBe(1)
    expect(await Edicion.count()).toBe(1)
  })

  it('las tablas de la Copa dan lo mismo antes y despues de migrar', async () => {
    await armarDatos()
    const generalAntes = await CopaService.tablaGeneral(2026)
    const categoriaAntes = await CopaService.tablaPorCategoria(2026, 'RECURVO')

    await MigracionEdicionService.migrar({ anio: 2026 })

    expect(await CopaService.tablaGeneral(2026)).toEqual(generalAntes)
    expect(await CopaService.tablaPorCategoria(2026, 'RECURVO')).toEqual(categoriaAntes)
  })

  it('en simulacion informa lo que haria pero no escribe nada', async () => {
    const { t1 } = await armarDatos()

    const r = await MigracionEdicionService.migrar({ anio: 2026, simular: true })

    expect(r).toMatchObject({ simulado: true, torneosAsignados: 2, copaCreada: true })
    expect(await Copa.count()).toBe(0)
    expect(await Edicion.count()).toBe(0)
    expect((await Torneo.findByPk(t1.id))?.edicionId).toBeNull()
  })

  it('avisa si quedan torneos abiertos en la edicion', async () => {
    await crearTorneo({ esCopaCARPO: true, anio: 2026, estado: EstadoTorneo.ABIERTO })

    const r = await MigracionEdicionService.migrar({ anio: 2026 })

    expect(r.torneosAbiertos).toBe(1)
  })

  it('se corta y no cambia nada si un torneo de la Copa esta asignado a otra edicion', async () => {
    const copa = await Copa.create({ nombre: 'Otra copa' } as any)
    const otra = await Edicion.create({ copaId: copa.id, anio: 2030, nombre: 'Otra 2030' } as any)
    const sinAsignar = await crearTorneo({ esCopaCARPO: true, anio: 2026 })
    await crearTorneo({ esCopaCARPO: true, anio: 2026, edicionId: otra.id })

    await expect(MigracionEdicionService.migrar({ anio: 2026 })).rejects.toThrow('otra edición')

    expect((await Torneo.findByPk(sinAsignar.id))?.edicionId).toBeNull()
    expect(await Edicion.count({ where: { anio: 2026 } })).toBe(0)
  })

  it('sirve para cualquier año: la 2027 se migra igual sin tocar codigo', async () => {
    await crearTorneo({ esCopaCARPO: true, anio: 2027 })

    const r = await MigracionEdicionService.migrar({ anio: 2027 })

    expect(r.torneosAsignados).toBe(1)
    expect((await Edicion.findOne({ where: { anio: 2027 } }))?.nombre).toBe('Copa CARPO 2027')
  })
})

describe('MigracionEdicionService.revertir', () => {
  it('deja los torneos sin edicion y borra la edicion y la Copa, sin tocar participaciones', async () => {
    const { t1 } = await armarDatos()
    const generalAntes = await CopaService.tablaGeneral(2026)
    await MigracionEdicionService.migrar({ anio: 2026 })

    const r = await MigracionEdicionService.revertir({ anio: 2026 })

    expect(r).toEqual({ torneosLiberados: 2, edicionBorrada: true })
    expect(await Edicion.count()).toBe(0)
    expect(await Copa.count()).toBe(0)
    expect((await Torneo.findByPk(t1.id))?.edicionId).toBeNull()
    expect(await CopaService.tablaGeneral(2026)).toEqual(generalAntes)
  })

  it('si no hay edicion no hace nada', async () => {
    expect(await MigracionEdicionService.revertir({ anio: 2026 })).toEqual({ torneosLiberados: 0, edicionBorrada: false })
  })
})
