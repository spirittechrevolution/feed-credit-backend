const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AuditLog = sequelize.define('AuditLog', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: 'users', key: 'id' },
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false,
    // Ex: 'SUBSCRIPTION_APPROVED', 'PAYMENT_VALIDATED', 'USER_BLOCKED'
  },
  entity_type: {
    type: DataTypes.STRING(50),
    allowNull: true,
    // Ex: 'Subscription', 'Payment', 'User'
  },
  entity_id: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  details: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true,
  },
}, {
  tableName: 'audit_logs',
  timestamps: true,
  underscored: true,
  updatedAt: false, // Les logs ne sont jamais modifiés
});

module.exports = AuditLog;
