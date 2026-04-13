const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { PAYMENT_STATUS, PAYMENT_METHODS } = require('../config/constants');

const Payment = sequelize.define('Payment', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'subscriptions', key: 'id' },
  },
  amount: {
    type: DataTypes.DECIMAL(15, 0),
    allowNull: false,
    validate: { min: 0 },
  },
  method: {
    type: DataTypes.ENUM(...Object.values(PAYMENT_METHODS)),
    allowNull: false,
  },
  // Identifiant de transaction Wave / Orange Money
  transaction_id: {
    type: DataTypes.STRING(100),
    allowNull: true,
    unique: true,
  },
  status: {
    type: DataTypes.ENUM(...Object.values(PAYMENT_STATUS)),
    defaultValue: PAYMENT_STATUS.PENDING,
    allowNull: false,
  },
  // Numéro d'échéance payée dans le payment_schedule
  schedule_index: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  paid_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  validated_by: {
    type: DataTypes.UUID,
    allowNull: true, // FK vers User (admin) pour paiement manuel
  },
  failure_reason: {
    type: DataTypes.STRING(255),
    allowNull: true,
  },
}, {
  tableName: 'payments',
  timestamps: true,
  underscored: true,
});

module.exports = Payment;
