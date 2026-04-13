const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { TRUST_SCORE, ROLES } = require('../config/constants');

const User = sequelize.define('User', {
    date_naissance: {
      type: DataTypes.DATEONLY,
      allowNull: true,
      validate: {
        isDate: true,
      },
    },
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  keycloak_id: {
    type: DataTypes.STRING(100),
    unique: true,
    allowNull: true,
  },
  phone: {
    type: DataTypes.STRING(20),
    unique: true,
    allowNull: false,
    validate: { notEmpty: true },
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { notEmpty: true },
  },
  role: {
    type: DataTypes.ENUM(ROLES.ADMIN, ROLES.USER),
    defaultValue: ROLES.USER,
    allowNull: false,
  },
  trust_score: {
    type: DataTypes.INTEGER,
    defaultValue: TRUST_SCORE.INITIAL,
    allowNull: false,
  },
  credit_limit: {
    type: DataTypes.DECIMAL(15, 0),
    defaultValue: 50000, // 50 000 FCFA par défaut
  },
  email: {
    type: DataTypes.STRING(150),
    allowNull: true,
    unique: true,
    validate: { isEmail: { msg: 'Format email invalide' } },
  },
  is_blocked: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
});

module.exports = User;
