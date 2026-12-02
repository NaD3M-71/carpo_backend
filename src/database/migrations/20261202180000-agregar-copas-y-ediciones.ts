import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

// Fase 1: la Copa pasa a ser una serie con ediciones por año.
// Crea copas y ediciones, y agrega torneos.edicionId (nullable: los torneos
// existentes quedan sin edicion hasta la migracion de la edicion 2026).
// No modifica ni borra ningun dato existente.
//
// Los valores del ENUM se escriben a mano: no se importan de los modelos.

const ESTADO_EDICION = ['BORRADOR', 'INSCRIPCION_ABIERTA', 'EN_CURSO', 'FINALIZADA'];

const id = { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true };
const marcasDeTiempo = {
  createdAt: { type: DataTypes.DATE, allowNull: false },
  updatedAt: { type: DataTypes.DATE, allowNull: false }
};

export const up: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.createTable('copas', {
    id,
    nombre: { type: DataTypes.STRING(150), allowNull: false },
    descripcion: { type: DataTypes.TEXT, allowNull: true },
    ...marcasDeTiempo
  });
  await queryInterface.addIndex('copas', ['nombre'], { unique: true, name: 'copas_nombre' });

  await queryInterface.createTable('ediciones', {
    id,
    copaId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'copas', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'NO ACTION'
    },
    anio: { type: DataTypes.INTEGER, allowNull: false },
    nombre: { type: DataTypes.STRING(150), allowNull: false },
    estado: { type: DataTypes.ENUM(...ESTADO_EDICION), allowNull: false, defaultValue: 'BORRADOR' },
    fechaInicio: { type: DataTypes.DATEONLY, allowNull: true },
    fechaFin: { type: DataTypes.DATEONLY, allowNull: true },
    valorInscripcion: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    ...marcasDeTiempo
  });
  await queryInterface.addIndex('ediciones', ['copaId', 'anio'], {
    unique: true,
    name: 'ediciones_copa_id_anio'
  });

  await queryInterface.addColumn('torneos', 'edicionId', {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: { model: 'ediciones', key: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'NO ACTION'
  });
};

// Revierte el esquema. Si ya hay datos en copas o ediciones, se pierden: antes
// de revertir en una base real, respaldar (docs/respaldo.md).
export const down: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('torneos', 'edicionId');
  await queryInterface.dropTable('ediciones');
  await queryInterface.dropTable('copas');
};
