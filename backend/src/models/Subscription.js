const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { SUBSCRIPTION_STATUS } = require('../config/constants');

const Subscription = sequelize.define('Subscription', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'users', key: 'id' },
  },
  offer_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'offers', key: 'id' },
  },
  total_amount: {
    type: DataTypes.DECIMAL(15, 0),
    allowNull: false,
  },
  deposit_amount: {
    type: DataTypes.DECIMAL(15, 0),
    defaultValue: 0, // Acompte calculé selon le score de confiance
  },
  status: {
    type: DataTypes.ENUM(...Object.values(SUBSCRIPTION_STATUS)),
    defaultValue: SUBSCRIPTION_STATUS.PENDING,
    allowNull: false,
  },
  // Échéancier calculé au moment de la souscription
  // [{due_date: "2025-11-30", amount: 275000, paid: false}]
  payment_schedule: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  approved_at: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  approved_by: {
    type: DataTypes.UUID,
    allowNull: true, // FK vers User (admin)
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  tableName: 'subscriptions',
  timestamps: true,
  underscored: true,
});

module.exports = Subscription;
