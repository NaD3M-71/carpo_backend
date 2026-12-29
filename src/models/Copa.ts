import {
  Table,
  Column,
  Model,
  DataType,
  AllowNull,
  HasMany
} from 'sequelize-typescript';
import { Edicion } from './Edicion';

// La serie de torneos (por ejemplo "Copa CARPO"). Cada año es una Edicion.
@Table({
  tableName: 'copas',
  timestamps: true
})
export class Copa extends Model {
  @Column({
    type: DataType.STRING(150),
    allowNull: false,
    unique: true
  })
  declare nombre: string;

  @AllowNull(true)
  @Column({
    type: DataType.TEXT
  })
  declare descripcion: string | null;

  @HasMany(() => Edicion)
  declare ediciones: Edicion[];
}
