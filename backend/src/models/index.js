const { sequelize } = require('../config/database');
const User = require('./User');
const Offer = require('./Offer');
const Subscription = require('./Subscription');
const Payment = require('./Payment');
const AuditLog = require('./AuditLog');

// ── Associations ─────────────────────────────────────────────────────────────

// Un utilisateur a plusieurs souscriptions
User.hasMany(Subscription, { foreignKey: 'user_id', as: 'subscriptions' });
Subscription.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Une offre a plusieurs souscriptions
Offer.hasMany(Subscription, { foreignKey: 'offer_id', as: 'subscriptions' });
Subscription.belongsTo(Offer, { foreignKey: 'offer_id', as: 'offer' });

// Une souscription a plusieurs paiements
Subscription.hasMany(Payment, { foreignKey: 'subscription_id', as: 'payments' });
Payment.belongsTo(Subscription, { foreignKey: 'subscription_id', as: 'subscription' });

// Un admin crée des offres
User.hasMany(Offer, { foreignKey: 'created_by', as: 'created_offers' });
Offer.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// Logs d'audit liés à un utilisateur
User.hasMany(AuditLog, { foreignKey: 'user_id', as: 'audit_logs' });
AuditLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// ─────────────────────────────────────────────────────────────────────────────

module.exports = { sequelize, User, Offer, Subscription, Payment, AuditLog };
