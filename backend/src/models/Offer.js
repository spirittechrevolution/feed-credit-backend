const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { OFFER_STATUS, PAYMENT_MODES } = require('../config/constants');

const Offer = sequelize.define('Offer', {
    emoji: {
      type: DataTypes.STRING(4),
      allowNull: true,
      comment: 'Emoji illustratif de l\'offre',
    },
    deposit: {
      type: DataTypes.DECIMAL(15, 0),
      allowNull: false,
      defaultValue: 0,
      comment: 'Acompte requis (FCFA)',
    },
    category: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: 'Catégorie de l\'offre (Viande, Poisson, etc.)',
    },
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  product_name: {
    type: DataTypes.STRING(100),
    allowNull: false,
    validate: { notEmpty: true },
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  price_cash: {
    type: DataTypes.DECIMAL(15, 0),
    allowNull: true,
  },
  price_credit: {
    type: DataTypes.DECIMAL(15, 0),
    allowNull: true,
  },
  payment_mode: {
    type: DataTypes.ENUM(...Object.values(PAYMENT_MODES)),
    allowNull: false,
    defaultValue: PAYMENT_MODES.CASH,
  },
  // Échéancier personnalisé : [{week: 1, amount: 10000}, ...]
  custom_schedule: {
    type: DataTypes.JSONB,
    allowNull: true,
  },
  max_clients: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 10,
    validate: { min: 1 },
  },
  current_clients: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  due_date: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM(...Object.values(OFFER_STATUS)),
    defaultValue: OFFER_STATUS.DRAFT,
    allowNull: false,
  },
  // Pour les offres de type groupe (tontine)
  is_group: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true, // FK vers User (admin)
  },
}, {
  tableName: 'offers',
  timestamps: true,
  underscored: true,
});

module.exports = Offer;
