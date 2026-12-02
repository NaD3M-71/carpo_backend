import {
  Table,
  Column,
  Model,
  DataType,
  ForeignKey,
  AllowNull
} from 'sequelize-typescript';
import { Arquero } from './Arquero';

// Registro de quien hizo que y cuando. Pensado para reutilizarse en otras
// entidades: guarda una referencia generica (entidad + entidadId) y el valor
// anterior y el nuevo. Hoy lo usan las ediciones de la Copa.
// Algunos motores (MariaDB) devuelven las columnas JSON como texto.
const leerJson = (valor: unknown) => (typeof valor === 'string' ? JSON.parse(valor) : valor);

@Table({
  tableName: 'registro_cambios',
  timestamps: true,
  updatedAt: false,
  indexes: [{ fields: ['entidad', 'entidadId'] }]
})
export class RegistroCambio extends Model {
  @ForeignKey(() => Arquero)
  @AllowNull(true)
  @Column({
    type: DataType.INTEGER,
    allowNull: true
  })
  declare usuarioId: number | null;

  @Column({
    type: DataType.STRING(50),
    allowNull: false
  })
  declare accion: string;

  @Column({
    type: DataType.STRING(50),
    allowNull: false
  })
  declare entidad: string;

  @Column({
    type: DataType.INTEGER,
    allowNull: false
  })
  declare entidadId: number;

  @AllowNull(true)
  @Column({
    type: DataType.JSON,
    get(this: RegistroCambio) {
      return leerJson(this.getDataValue('valorAnterior'));
    }
  })
  declare valorAnterior: Record<string, unknown> | null;

  @AllowNull(true)
  @Column({
    type: DataType.JSON,
    get(this: RegistroCambio) {
      return leerJson(this.getDataValue('valorNuevo'));
    }
  })
  declare valorNuevo: Record<string, unknown> | null;
}
