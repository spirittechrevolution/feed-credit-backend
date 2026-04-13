const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { Payment, Subscription, User, Offer } = require('../models');
const { PAYMENT_STATUS, PAYMENT_METHODS, SUBSCRIPTION_STATUS, TRUST_SCORE } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * POST /api/payments/initiate
 * Initie un paiement Wave ou Orange Money pour une souscription.
 * Body : { subscription_id, method, schedule_index }
 */
async function initiatePayment(req, res, next) {
  try {
    const { subscription_id, method, schedule_index } = req.body;

    if (!subscription_id || !method) {
      return res.status(400).json({ error: 'subscription_id et method sont obligatoires' });
    }
    if (!Object.values(PAYMENT_METHODS).includes(method)) {
      return res.status(400).json({ error: `Méthode invalide. Valeurs acceptées : ${Object.values(PAYMENT_METHODS).join(', ')}` });
    }

    const subscription = await Subscription.findByPk(subscription_id, {
      include: [{ model: Offer, as: 'offer' }],
    });
    if (!subscription) return res.status(404).json({ error: 'Souscription introuvable' });
    if (![SUBSCRIPTION_STATUS.APPROVED, SUBSCRIPTION_STATUS.ACTIVE].includes(subscription.status)) {
      return res.status(400).json({ error: 'La souscription doit être approuvée pour initier un paiement' });
    }

    // Déterminer le montant depuis le calendrier ou le total restant
    let amount;
    const scheduleIndex = schedule_index ?? 0;
    if (subscription.payment_schedule && Array.isArray(subscription.payment_schedule)) {
      const step = subscription.payment_schedule[scheduleIndex];
      if (!step) return res.status(400).json({ error: `Étape de paiement ${scheduleIndex} introuvable` });
      amount = step.amount;
    } else {
      amount = subscription.total_amount;
    }

    const transactionId = `TXN-${uuidv4()}`;
    const payment = await Payment.create({
      subscription_id,
      amount,
      method,
      transaction_id: transactionId,
      status: PAYMENT_STATUS.PENDING,
      schedule_index: scheduleIndex,
    });

    // Initier le paiement auprès du prestataire (Wave ou Orange)
    let paymentUrl = null;
    if (method !== PAYMENT_METHODS.MANUAL) {
      paymentUrl = await requestPaymentProvider(method, amount, transactionId);
    }

    logger.info(`Paiement initié : id=${payment.id} méthode=${method} montant=${amount}`);
    res.status(201).json({
      payment,
      payment_url: paymentUrl,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/payments/callback
 * Webhook appelé par Wave ou Orange Money après paiement.
 * Body fourni par le prestataire (transaction_id, status).
 */
async function paymentCallback(req, res, next) {
  try {
    const { transaction_id, status, provider_ref } = req.body;
    if (!transaction_id) {
      return res.status(400).json({ error: 'transaction_id manquant' });
    }

    const payment = await Payment.findOne({ where: { transaction_id } });
    if (!payment) {
      logger.warn(`Callback reçu pour transaction inconnue : ${transaction_id}`);
      return res.status(404).json({ error: 'Paiement introuvable' });
    }

    const newStatus = status === 'SUCCESS' ? PAYMENT_STATUS.COMPLETED : PAYMENT_STATUS.FAILED;
    await payment.update({
      status: newStatus,
      paid_at: newStatus === PAYMENT_STATUS.COMPLETED ? new Date() : null,
      failure_reason: newStatus === PAYMENT_STATUS.FAILED ? (provider_ref || 'Échec de paiement') : null,
    });

    if (newStatus === PAYMENT_STATUS.COMPLETED) {
      await _handleSuccessfulPayment(payment);
    }

    logger.info(`Callback paiement : transaction=${transaction_id} → ${newStatus}`);
    res.json({ received: true });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/payments/:id/validate  — Admin : validation manuelle d'un paiement
 */
async function validatePayment(req, res, next) {
  try {
    const payment = await Payment.findByPk(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Paiement introuvable' });
    if (payment.status !== PAYMENT_STATUS.PENDING) {
      return res.status(400).json({ error: 'Ce paiement n\'est pas en attente de validation' });
    }

    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });
    await payment.update({
      status: PAYMENT_STATUS.COMPLETED,
      paid_at: new Date(),
      validated_by: admin?.id ?? null,
    });

    await _handleSuccessfulPayment(payment);

    logger.info(`Paiement validé manuellement : id=${payment.id} par admin=${req.user.id}`);
    res.json(payment);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/payments/stats  — Admin : statistiques des paiements
 */
async function paymentStats(req, res, next) {
  try {
    const { sequelize } = require('../models');
    const { Op } = require('sequelize');

    const [completed, pending, failed] = await Promise.all([
      Payment.count({ where: { status: PAYMENT_STATUS.COMPLETED } }),
      Payment.count({ where: { status: PAYMENT_STATUS.PENDING } }),
      Payment.count({ where: { status: PAYMENT_STATUS.FAILED } }),
    ]);

    const totalCollected = await Payment.sum('amount', { where: { status: PAYMENT_STATUS.COMPLETED } });

    res.json({
      completed,
      pending,
      failed,
      total_collected: totalCollected || 0,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Logique post-paiement réussi : met à jour la souscription, le score, etc.
 */
async function _handleSuccessfulPayment(payment) {
  const subscription = await Subscription.findByPk(payment.subscription_id, {
    include: [{ model: User, as: 'user' }],
  });
  if (!subscription) return;

  // Mettre la souscription en ACTIVE si elle était APPROVED
  if (subscription.status === SUBSCRIPTION_STATUS.APPROVED) {
    await subscription.update({ status: SUBSCRIPTION_STATUS.ACTIVE });
  }

  // Mettre à jour le calendrier de paiement
  if (Array.isArray(subscription.payment_schedule)) {
    const schedule = subscription.payment_schedule.map((step, i) => {
      if (i === payment.schedule_index) return { ...step, status: 'completed' };
      return step;
    });
    await subscription.update({ payment_schedule: schedule });

    // Vérifier si toutes les étapes sont complètes
    const allDone = schedule.every((s) => s.status === 'completed');
    if (allDone) {
      await subscription.update({ status: SUBSCRIPTION_STATUS.COMPLETED });
      // Bonus de score pour paiement complet
      if (subscription.user) {
        await subscription.user.increment('trust_score', { by: TRUST_SCORE.ON_TIME_PAYMENT });
      }
    }
  }
}

/**
 * Appelle l'API du prestataire de paiement (Wave / Orange Money).
 * Retourne l'URL de paiement ou null si non configuré.
 */
async function requestPaymentProvider(method, amount, transactionId) {
  const baseUrl = process.env.SMS_API_URL; // À remplacer par WAVE_API_URL / ORANGE_API_URL
  if (!baseUrl) return null;

  try {
    if (method === PAYMENT_METHODS.WAVE) {
      const response = await axios.post(`${baseUrl}/wave/initiate`, {
        amount,
        currency: 'XOF',
        client_reference: transactionId,
        callback_url: `${process.env.APP_BASE_URL || 'http://localhost:3000'}/api/payments/callback`,
      }, {
        headers: { Authorization: `Bearer ${process.env.WAVE_API_KEY || ''}` },
        timeout: 10000,
      });
      return response.data?.payment_url ?? null;
    }
    if (method === PAYMENT_METHODS.ORANGE) {
      const response = await axios.post(`${baseUrl}/orange/initiate`, {
        amount,
        currency: 'XOF',
        order_id: transactionId,
        notif_url: `${process.env.APP_BASE_URL || 'http://localhost:3000'}/api/payments/callback`,
      }, {
        headers: { Authorization: `Bearer ${process.env.ORANGE_API_KEY || ''}` },
        timeout: 10000,
      });
      return response.data?.payment_url ?? null;
    }
  } catch (err) {
    logger.warn(`Erreur prestataire ${method} : ${err.message}`);
    return null;
  }
  return null;
}

module.exports = { initiatePayment, paymentCallback, validatePayment, paymentStats };
