import {
  Table,
  Column,
  Model,
  DataType,
  ForeignKey,
  BelongsTo,
  HasMany,
  Default,
  AllowNull
} from 'sequelize-typescript';
import { Copa } from './Copa';
import { Torneo } from './Torneo';

export enum EstadoEdicion {
  BORRADOR = 'BORRADOR',
  INSCRIPCION_ABIERTA = 'INSCRIPCION_ABIERTA',
  EN_CURSO = 'EN_CURSO',
  FINALIZADA = 'FINALIZADA'
}

// Un año de una Copa. El año es un dato de la edicion, no una constante del
// codigo. No guarda categorias ni reglas de puntaje: son globales para todas
// las ediciones (ver docs/puntaje.md).
@Table({
  tableName: 'ediciones',
  timestamps: true,
  indexes: [
    {
      unique: true,
      fields: ['copaId', 'anio']
    }
  ]
})
export class Edicion extends Model {
  @ForeignKey(() => Copa)
  @Column({
    type: DataType.INTEGER,
    allowNull: false
  })
  declare copaId: number;

  @BelongsTo(() => Copa)
  declare copa: Copa;

  @Column({
    type: DataType.INTEGER,
    allowNull: false
  })
  declare anio: number;

  @Column({
    type: DataType.STRING(150),
    allowNull: false
  })
  declare nombre: string;

  @Default(EstadoEdicion.BORRADOR)
  @Column({
    type: DataType.ENUM(...Object.values(EstadoEdicion)),
    allowNull: false
  })
  declare estado: EstadoEdicion;

  @AllowNull(true)
  @Column({
    type: DataType.DATEONLY
  })
  declare fechaInicio: string | null;

  @AllowNull(true)
  @Column({
    type: DataType.DATEONLY
  })
  declare fechaFin: string | null;

  // Valor de la inscripcion a la edicion. DECIMAL: Sequelize lo devuelve como texto.
  @AllowNull(true)
  @Column({
    type: DataType.DECIMAL(10, 2)
  })
  declare valorInscripcion: string | null;

  @HasMany(() => Torneo)
  declare torneos: Torneo[];
}
