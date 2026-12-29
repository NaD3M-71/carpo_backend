import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

// Nuevo rol TESORERO (para la futura gestion de cuotas y morosidad).
// Solo amplia el ENUM de arqueros.rol: no cambia ningun dato.
// Los valores del ENUM se escriben a mano: no se importan de los modelos.

export const up: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.changeColumn('arqueros', 'rol', {
    type: DataTypes.ENUM('ADMIN', 'SUPERADMIN', 'TESORERO', 'USER'),
    allowNull: false,
    defaultValue: 'USER'
  });
};

// Los tesoreros vuelven a ser USER para poder quitar el valor del ENUM.
export const down: Migracion = async ({ context: queryInterface }) => {
  await queryInterface.sequelize.query("UPDATE arqueros SET rol = 'USER' WHERE rol = 'TESORERO'");
  await queryInterface.changeColumn('arqueros', 'rol', {
    type: DataTypes.ENUM('ADMIN', 'SUPERADMIN', 'USER'),
    allowNull: false,
    defaultValue: 'USER'
  });
};
