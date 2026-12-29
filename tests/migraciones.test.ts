import { DataTypes } from 'sequelize'
import { db } from '../src/config/db'
import { migrator } from '../src/database/migrator'
import { limpiarBase, cerrarBase } from './helpers/db'
import { crearArquero, crearTorneo } from './helpers/factories'
import { Arquero } from '../src/models/Arquero'
import { Torneo } from '../src/models/Torneo'
import { Copa } from '../src/models/Copa'
import { Edicion } from '../src/models/Edicion'

const baseline = require('../src/database/migrations/20261201000000-baseline')

afterAll(async () => {
  await limpiarBase()
  await cerrarBase()
})

describe('migraciones', () => {
  it('el esquema armado por las migraciones coincide con los modelos', async () => {
    const queryInterface = db.getQueryInterface()

    for (const modelo of Object.values(db.models)) {
      const tabla = await queryInterface.describeTable(modelo.tableName)
      const atributos = Object.entries(modelo.rawAttributes)
      const campos = atributos.map(([nombre, atributo]) => (atributo as any).field ?? nombre)

      // no sobran ni faltan columnas
      expect(Object.keys(tabla).sort()).toEqual([...campos].sort())

      for (const [nombre, atributo] of atributos) {
        const campo = (atributo as any).field ?? nombre
        const columna = tabla[campo]
        const esperadoNulo = (atributo as any).allowNull !== false && !(atributo as any).primaryKey
        expect({ tabla: modelo.tableName, campo, allowNull: columna.allowNull }).toEqual({
          tabla: modelo.tableName,
          campo,
          allowNull: esperadoNulo
        })

        const tipo = (atributo as any).type
        if (tipo instanceof DataTypes.ENUM) {
          const valores = (tipo as any).values.map((v: string) => `'${v}'`).join(',')
          expect(columna.type.toLowerCase()).toBe(`enum(${valores})`.toLowerCase())
        }
      }
    }
  })

  it('volver a aplicar las migraciones no hace nada', async () => {
    expect(await migrator.pending()).toEqual([])
    expect(await migrator.up()).toEqual([])
  })

  it('en una base que ya existe, el baseline solo se registra y no toca los datos', async () => {
    await limpiarBase()
    const arquero = await crearArquero()

    // simula una base creada antes de las migraciones: tablas y datos, sin registro del baseline
    await db.query("DELETE FROM `migraciones` WHERE `name` LIKE '%baseline%'")
    expect((await migrator.pending()).length).toBe(1)

    await migrator.up()

    expect(await Arquero.count()).toBe(1)
    expect((await Arquero.findByPk(arquero.id))?.email).toBe(arquero.email)
    expect(await migrator.pending()).toEqual([])
  })

  it('el baseline no se puede revertir', async () => {
    await expect(baseline.down({ context: db.getQueryInterface() })).rejects.toThrow()
  })

  it('la migracion de ediciones se revierte y se vuelve a aplicar sin perder torneos', async () => {
    await limpiarBase()
    const queryInterface = db.getQueryInterface()
    const torneo = await crearTorneo()

    // Se revierten las migraciones posteriores hasta llegar a la de ediciones.
    const revertidas = await migrator.down({ to: '20261202180000-agregar-copas-y-ediciones.ts' })
    expect(revertidas.map(m => m.name)).toEqual([
      expect.stringContaining('rol-tesorero'),
      expect.stringContaining('simplificar-ediciones'),
      expect.stringContaining('registro-de-cambios'),
      expect.stringContaining('copas-y-ediciones')
    ])
    const tablas = (await queryInterface.showAllTables()).map((t: any) => (typeof t === 'string' ? t : t.tableName))
    expect(tablas).not.toContain('ediciones')
    expect(tablas).not.toContain('copas')
    expect(Object.keys(await queryInterface.describeTable('torneos'))).not.toContain('edicionId')

    await migrator.up()
    expect(await migrator.pending()).toEqual([])
    expect((await Torneo.findByPk(torneo.id))?.edicionId).toBeNull()
  })

  it('una edicion es unica por copa y año, y un torneo puede asignarse a una edicion', async () => {
    await limpiarBase()
    const copa = await Copa.create({ nombre: 'Copa CARPO' } as any)
    const edicion = await Edicion.create({ copaId: copa.id, anio: 2026, nombre: 'Copa CARPO 2026' } as any)
    expect(edicion.estado).toBe('EN_CURSO')

    await expect(
      Edicion.create({ copaId: copa.id, anio: 2026, nombre: 'Repetida' } as any)
    ).rejects.toThrow()

    const torneo = await crearTorneo({ edicionId: edicion.id })
    const conEdicion = await Torneo.findByPk(torneo.id, { include: [Edicion] })
    expect(conEdicion?.edicion?.anio).toBe(2026)
  })
})
