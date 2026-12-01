import bcrypt from 'bcrypt'
import {
  Arquero,
  CategoriaGeneral,
  Lateralidad,
  Rol,
  Sexo,
  TipoArco
} from '../../src/models/Arquero'
import { Torneo, EstadoTorneo, ModalidadTorneo } from '../../src/models/Torneo'
import { Participacion } from '../../src/models/Participacion'
import { CategoriaModalidad } from '../../src/models/CategoriaModalidad'

export const PASSWORD_DE_PRUEBA = 'Clave123'

let contador = 0
const siguiente = () => ++contador

export async function crearArquero(overrides: Record<string, any> = {}): Promise<Arquero> {
  const n = siguiente()
  const { password, ...resto } = overrides
  return Arquero.create({
    nombre: `Nombre${n}`,
    apellido: `Apellido${n}`,
    dni: 30000000 + n,
    email: `arquero${n}@test.com`,
    // costo 4 para que las pruebas sean rapidas
    password: await bcrypt.hash(password ?? PASSWORD_DE_PRUEBA, 4),
    telefono: '2804000000',
    tipoArco: TipoArco.RECURVO,
    lateralidad: Lateralidad.DIESTRO,
    categoriaGeneral: CategoriaGeneral.SENIOR,
    sexo: Sexo.MASCULINO,
    rol: Rol.USER,
    isActive: true,
    ...resto
  } as any)
}

export async function crearTorneo(overrides: Record<string, any> = {}): Promise<Torneo> {
  const n = siguiente()
  return Torneo.create({
    nombre: `Torneo ${n}`,
    modalidad: ModalidadTorneo.TRES_D,
    fechaInicio: new Date('2026-05-10T12:00:00Z'),
    esCopaCARPO: true,
    anio: 2026,
    estado: EstadoTorneo.ABIERTO,
    activo: true,
    ...overrides
  } as any)
}

// Categoria especifica sembrada por el seed (por ejemplo 3D + SENIOR)
export async function buscarCategoria(
  modalidad: ModalidadTorneo,
  categoriaGeneral: CategoriaGeneral
): Promise<CategoriaModalidad> {
  const categoria = await CategoriaModalidad.findOne({ where: { modalidad, categoriaGeneral } })
  if (!categoria) {
    throw new Error(`No hay categoria sembrada para ${modalidad} / ${categoriaGeneral}`)
  }
  return categoria
}

export async function crearParticipacion(
  datos: { arquero: Arquero; torneo: Torneo } & Record<string, any>
): Promise<Participacion> {
  const { arquero, torneo, ...resto } = datos
  const categoria = await buscarCategoria(torneo.modalidad, arquero.categoriaGeneral)
  return Participacion.create({
    arqueroId: arquero.id,
    torneoId: torneo.id,
    categoriaEspecificaId: categoria.id,
    tipoArco: arquero.tipoArco,
    sexo: arquero.sexo,
    ...resto
  } as any)
}
