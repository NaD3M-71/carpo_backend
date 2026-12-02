import { DataTypes } from 'sequelize';
import type { Migracion } from '../migrator';

// Baseline: el esquema que tenia la base cuando se pasó de db.sync() a
// migraciones versionadas.
//
// En una base que ya existe (produccion, desarrollo) NO se toca nada: se asume
// que las tablas son las creadas por sync y la migracion solo queda registrada.
// En una base vacia crea todas las tablas.
//
// Los valores de los ENUM se escriben a mano a proposito: no se importan de los
// modelos porque estos van a cambiar y esta migracion no debe cambiar con ellos.

const TIPO_ARCO = ['RECURVO', 'COMPUESTO', 'LONGBOW', 'TRADICIONAL', 'RASO'];
const CATEGORIA_GENERAL = ['ESCUELA', 'SENIOR'];
const SEXO = ['MASCULINO', 'FEMENINO', 'OTRO'];
const MODALIDAD = ['3D', 'AIRE_LIBRE', 'MULTI_TARGET', 'SALA', 'CAMPO'];

const id = { type: DataTypes.INTEGER, allowNull: false, primaryKey: true, autoIncrement: true };
const marcasDeTiempo = {
  createdAt: { type: DataTypes.DATE, allowNull: false },
  updatedAt: { type: DataTypes.DATE, allowNull: false }
};

export const up: Migracion = async ({ context: queryInterface }) => {
  const existentes = (await queryInterface.showAllTables()).map((t: any) =>
    typeof t === 'string' ? t : t.tableName
  );
  if (existentes.includes('arqueros')) {
    console.log('Baseline: la base ya tiene tablas, se registra sin cambios.');
    return;
  }

  await queryInterface.createTable('arqueros', {
    id,
    nombre: { type: DataTypes.STRING(100), allowNull: false },
    apellido: { type: DataTypes.STRING(100), allowNull: false },
    dni: { type: DataTypes.INTEGER, allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    password: { type: DataTypes.STRING(255), allowNull: false },
    telefono: { type: DataTypes.STRING(50), allowNull: false },
    direccion: { type: DataTypes.STRING(255), allowNull: true },
    fechaNacimiento: { type: DataTypes.DATEONLY, allowNull: true },
    tipoArco: { type: DataTypes.ENUM(...TIPO_ARCO), allowNull: false },
    lateralidad: { type: DataTypes.ENUM('DIESTRO', 'ZURDO'), allowNull: false },
    categoriaGeneral: { type: DataTypes.ENUM(...CATEGORIA_GENERAL), allowNull: false },
    sexo: { type: DataTypes.ENUM(...SEXO), allowNull: false },
    edadCategoria: {
      type: DataTypes.ENUM('INFANTIL', 'SUB15', 'SUB18', 'SUB21', 'SENIOR'),
      allowNull: true
    },
    ultimaCuotaFecha: { type: DataTypes.DATEONLY, allowNull: true },
    ultimaCuotaMonto: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    fotoUrl: { type: DataTypes.STRING(500), allowNull: true },
    bio: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    rol: { type: DataTypes.ENUM('ADMIN', 'SUPERADMIN', 'USER'), allowNull: false, defaultValue: 'USER' },
    token: { type: DataTypes.STRING, allowNull: true },
    tokenExpiration: { type: DataTypes.DATE, allowNull: true },
    ...marcasDeTiempo
  });

  await queryInterface.createTable('torneos', {
    id,
    nombre: { type: DataTypes.STRING(150), allowNull: false },
    descripcion: { type: DataTypes.TEXT, allowNull: true },
    modalidad: { type: DataTypes.ENUM(...MODALIDAD), allowNull: false },
    fechaInicio: { type: DataTypes.DATE, allowNull: false },
    fechaFin: { type: DataTypes.DATE, allowNull: true },
    fechaLimiteInscripcion: { type: DataTypes.DATE, allowNull: true },
    lugar: { type: DataTypes.STRING(255), allowNull: true },
    esCopaCARPO: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    anio: { type: DataTypes.INTEGER, allowNull: false },
    estado: { type: DataTypes.ENUM('ABIERTO', 'CERRADO'), allowNull: false, defaultValue: 'ABIERTO' },
    activo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    ...marcasDeTiempo
  });

  await queryInterface.createTable('categorias_modalidades', {
    id,
    modalidad: { type: DataTypes.ENUM(...MODALIDAD), allowNull: false },
    nombre: { type: DataTypes.STRING(100), allowNull: false },
    categoriaGeneral: { type: DataTypes.ENUM(...CATEGORIA_GENERAL), allowNull: false },
    requiereSexo: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    distancia: { type: DataTypes.INTEGER, allowNull: true },
    descripcion: { type: DataTypes.STRING(255), allowNull: true },
    edadMinima: { type: DataTypes.INTEGER, allowNull: true },
    edadMaxima: { type: DataTypes.INTEGER, allowNull: true },
    ...marcasDeTiempo
  });

  await queryInterface.createTable('galerias', {
    id,
    titulo: { type: DataTypes.STRING(150), allowNull: false },
    descripcion: { type: DataTypes.TEXT, allowNull: true },
    link: { type: DataTypes.STRING(500), allowNull: false },
    ...marcasDeTiempo
  });

  await queryInterface.createTable('participaciones', {
    id,
    arqueroId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: { model: 'arqueros', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL'
    },
    torneoId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'torneos', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'NO ACTION'
    },
    categoriaEspecificaId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: { model: 'categorias_modalidades', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'NO ACTION'
    },
    tipoArco: { type: DataTypes.ENUM(...TIPO_ARCO), allowNull: false },
    sexo: { type: DataTypes.ENUM(...SEXO), allowNull: false },
    esInvitado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    invitadoNombre: { type: DataTypes.STRING(100), allowNull: true },
    invitadoApellido: { type: DataTypes.STRING(100), allowNull: true },
    puntajeClasificacion: { type: DataTypes.FLOAT, allowNull: true },
    posicionClasificacion: { type: DataTypes.INTEGER, allowNull: true },
    esMejorClasificacion: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    posicionFinal: { type: DataTypes.INTEGER, allowNull: true },
    medalla: { type: DataTypes.ENUM('ORO', 'PLATA', 'BRONCE'), allowNull: true },
    puntosBase: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    puntosExtra: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    puntosTotal: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    ...marcasDeTiempo
  });

  await queryInterface.addIndex('participaciones', ['arqueroId', 'torneoId'], {
    unique: true,
    name: 'participaciones_arquero_id_torneo_id'
  });
};

// El baseline no se revierte: en una base existente borraria datos reales.
export const down: Migracion = async () => {
  throw new Error('La migración baseline no se puede revertir.');
};
