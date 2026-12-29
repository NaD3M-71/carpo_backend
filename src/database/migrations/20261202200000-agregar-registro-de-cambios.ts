import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

// Tabla generica de registro de cambios (quien, que, cuando, valor anterior y
// nuevo). Empieza usandose para las ediciones de la Copa y queda lista para
// otras entidades. Solo agrega una tabla: no modifica ninguna existente.

export const up: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.createTable('registro_cambios', {
    id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true },
    usuarioId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'arqueros', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    },
    accion: { type: DataTypes.STRING(50), allowNull: false },
    entidad: { type: DataTypes.STRING(50), allowNull: false },
    entidadId: { type: DataTypes.INTEGER, allowNull: false },
    valorAnterior: { type: DataTypes.JSON, allowNull: true },
    valorNuevo: { type: DataTypes.JSON, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false }
  });
  await queryInterface.addIndex('registro_cambios', ['entidad', 'entidadId'], {
    name: 'registro_cambios_entidad_entidad_id'
  });
};

export const down: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('registro_cambios');
};
