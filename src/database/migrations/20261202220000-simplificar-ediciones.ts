import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

// Una edicion no tiene fechas propias ni fases: esta abierta (EN_CURSO) o
// cerrada (FINALIZADA), y se cierra cuando se juega su ultimo torneo.
// - Las ediciones en BORRADOR o INSCRIPCION_ABIERTA pasan a EN_CURSO.
// - Se eliminan fechaInicio y fechaFin (la fecha vive en cada torneo).
// Los valores del ENUM se escriben a mano: no se importan de los modelos.

const ESTADOS_NUEVOS = ['EN_CURSO', 'FINALIZADA'];
const ESTADOS_ANTERIORES = ['BORRADOR', 'INSCRIPCION_ABIERTA', 'EN_CURSO', 'FINALIZADA'];

export const up: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query(
    "UPDATE ediciones SET estado = 'EN_CURSO' WHERE estado IN ('BORRADOR', 'INSCRIPCION_ABIERTA')"
  );
  await queryInterface.changeColumn('ediciones', 'estado', {
    type: DataTypes.ENUM(...ESTADOS_NUEVOS),
    allowNull: false,
    defaultValue: 'EN_CURSO'
  });
  await queryInterface.removeColumn('ediciones', 'fechaInicio');
  await queryInterface.removeColumn('ediciones', 'fechaFin');
};

// Las fechas borradas no se recuperan: vuelven las columnas, vacias.
export const down: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('ediciones', 'fechaInicio', { type: DataTypes.DATEONLY, allowNull: true });
  await queryInterface.addColumn('ediciones', 'fechaFin', { type: DataTypes.DATEONLY, allowNull: true });
  await queryInterface.changeColumn('ediciones', 'estado', {
    type: DataTypes.ENUM(...ESTADOS_ANTERIORES),
    allowNull: false,
    defaultValue: 'BORRADOR'
  });
};
