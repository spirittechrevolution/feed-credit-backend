const { Subscription, Offer, User, Payment } = require('../models');
const { SUBSCRIPTION_STATUS, OFFER_STATUS, TRUST_SCORE } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * Calcule le pourcentage d'acompte selon le score de confiance (règle R-CR-03).
 * score > 50  → 0%
 * score 20-50 → 30%
 * score < 20  → 50%
 */
function depositPercent(trustScore) {
  if (trustScore > 50) return TRUST_SCORE.ACOMPTE_FULL;       // 0
  if (trustScore >= 20) return TRUST_SCORE.ACOMPTE_MEDIUM;    // 30
  return TRUST_SCORE.ACOMPTE_LOW;                              // 50
}

/**
 * POST /api/subscriptions
 * Un utilisateur souscrit à une offre active.
 */
async function subscribe(req, res, next) {
  try {
    const { offer_id } = req.body;
    if (!offer_id) return res.status(400).json({ error: 'offer_id est obligatoire' });

    const offer = await Offer.findByPk(offer_id);
    if (!offer) return res.status(404).json({ error: 'Offre introuvable' });
    if (offer.status !== OFFER_STATUS.ACTIVE) {
      return res.status(400).json({ error: 'L\'offre n\'est pas ouverte aux souscriptions' });
    }
    if (offer.current_clients >= offer.max_clients) {
      return res.status(400).json({ error: 'L\'offre est complète' });
    }

    // Retrouve le user en base (via keycloak_id ou id)
    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
    if (user.is_blocked) return res.status(403).json({ error: 'Votre compte est bloqué' });

    // Vérifie qu'il n'y a pas déjà une souscription active pour cette offre
    const existing = await Subscription.findOne({
      where: {
        user_id: user.id,
        offer_id,
        status: [SUBSCRIPTION_STATUS.PENDING, SUBSCRIPTION_STATUS.APPROVED, SUBSCRIPTION_STATUS.ACTIVE],
      },
    });
    if (existing) return res.status(400).json({ error: 'Vous avez déjà souscrit à cette offre' });

    const totalAmount = offer.price_credit || offer.price_cash;
    const pct = depositPercent(user.trust_score);
    const depositAmount = Math.round(totalAmount * pct / 100);

    const subscription = await Subscription.create({
      user_id: user.id,
      offer_id,
      total_amount: totalAmount,
      deposit_amount: depositAmount,
      status: SUBSCRIPTION_STATUS.PENDING,
    });

    logger.info(`Souscription créée : id=${subscription.id} user=${user.id} offre=${offer_id}`);
    res.status(201).json(subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/subscriptions/my
 */
async function mySubscriptions(req, res, next) {
  try {
    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    const subscriptions = await Subscription.findAll({
      where: { user_id: user.id },
      include: [{ model: Offer, as: 'offer' }],
      order: [['created_at', 'DESC']],
    });
    res.json(subscriptions);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/subscriptions/:offerId  — Admin : liste des souscripteurs d'une offre
 */
async function listByOffer(req, res, next) {
  try {
    const offer = await Offer.findByPk(req.params.offerId);
    if (!offer) return res.status(404).json({ error: 'Offre introuvable' });

    const subscriptions = await Subscription.findAll({
      where: { offer_id: req.params.offerId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'phone', 'trust_score'] }],
      order: [['created_at', 'ASC']],
    });
    res.json(subscriptions);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/subscriptions/:id/approve  — Admin
 */
async function approveSubscription(req, res, next) {
  try {
    const subscription = await Subscription.findByPk(req.params.id, {
      include: [{ model: Offer, as: 'offer' }],
    });
    if (!subscription) return res.status(404).json({ error: 'Souscription introuvable' });
    if (subscription.status !== SUBSCRIPTION_STATUS.PENDING) {
      return res.status(400).json({ error: `Seules les souscriptions en attente peuvent être approuvées (état actuel : ${subscription.status})` });
    }

    // Trouver l'admin en base
    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });

    // Générer le calendrier de paiement selon le mode de l'offre
    const schedule = buildPaymentSchedule(subscription.offer, subscription.total_amount, subscription.deposit_amount);

    await subscription.update({
      status: SUBSCRIPTION_STATUS.APPROVED,
      approved_at: new Date(),
      approved_by: admin?.id ?? null,
      notes: req.body.notes || null,
      payment_schedule: schedule,
    });

    // Incrémenter offer.current_clients
    await subscription.offer.increment('current_clients');
    if (subscription.offer.current_clients + 1 >= subscription.offer.max_clients) {
      await subscription.offer.update({ status: OFFER_STATUS.CLOSED });
    }

    logger.info(`Souscription approuvée : id=${subscription.id}`);
    res.json(subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/subscriptions/:id/reject  — Admin
 */
async function rejectSubscription(req, res, next) {
  try {
    const subscription = await Subscription.findByPk(req.params.id);
    if (!subscription) return res.status(404).json({ error: 'Souscription introuvable' });
    if (subscription.status !== SUBSCRIPTION_STATUS.PENDING) {
      return res.status(400).json({ error: 'Seules les souscriptions en attente peuvent être rejetées' });
    }

    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });
    await subscription.update({
      status: SUBSCRIPTION_STATUS.REJECTED,
      approved_by: admin?.id ?? null,
      notes: req.body.notes || null,
    });

    logger.info(`Souscription rejetée : id=${subscription.id}`);
    res.json(subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * Construit un calendrier de paiement selon le mode de l'offre.
 * Retourne un tableau d'objets { index, amount, due_date, status }.
 */
function buildPaymentSchedule(offer, totalAmount, depositAmount) {
  const schedule = [];
  const remaining = totalAmount - depositAmount;
  const now = new Date();

  if (depositAmount > 0) {
    schedule.push({ index: 0, label: 'Acompte', amount: depositAmount, due_date: now.toISOString(), status: 'pending' });
  }

  switch (offer.payment_mode) {
    case 'CASH':
      schedule.push({ index: schedule.length, label: 'Paiement comptant', amount: remaining, due_date: now.toISOString(), status: 'pending' });
      break;
    case 'FULL_END_MONTH': {
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      schedule.push({ index: schedule.length, label: 'Paiement fin de mois', amount: remaining, due_date: endOfMonth.toISOString(), status: 'pending' });
      break;
    }
    case 'WEEKLY': {
      const weeks = offer.max_clients > 0 ? Math.min(4, 4) : 4;
      const perWeek = Math.round(remaining / weeks);
      for (let w = 1; w <= weeks; w++) {
        const d = new Date(now);
        d.setDate(d.getDate() + w * 7);
        schedule.push({ index: schedule.length, label: `Semaine ${w}`, amount: w < weeks ? perWeek : remaining - perWeek * (weeks - 1), due_date: d.toISOString(), status: 'pending' });
      }
      break;
    }
    case 'CUSTOM':
      if (Array.isArray(offer.custom_schedule)) {
        offer.custom_schedule.forEach((item, i) => {
          const d = new Date(now);
          d.setDate(d.getDate() + (item.week || i + 1) * 7);
          schedule.push({ index: schedule.length, label: `Versement ${i + 1}`, amount: item.amount, due_date: d.toISOString(), status: 'pending' });
        });
      }
      break;
  }

  return schedule;
}

/**
 * GET /api/subscriptions/:id — Détail d'une souscription (commande)
 */
async function getSubscriptionDetail(req, res, next) {
  try {
    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
    const subscription = await Subscription.findOne({
      where: { id: req.params.id, user_id: user.id },
      include: [
        { model: Offer, as: 'offer' },
        { model: Payment, as: 'payments' },
      ],
    });
    if (!subscription) return res.status(404).json({ error: 'Souscription introuvable' });
    res.json(subscription);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/subscriptions/:id/refund — Statut de remboursement
 */
async function getRefundStatus(req, res, next) {
  try {
    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });
    const subscription = await Subscription.findOne({
      where: { id: req.params.id, user_id: user.id },
      include: [{ model: Payment, as: 'payments' }],
    });
    if (!subscription) return res.status(404).json({ error: 'Souscription introuvable' });
    const total = Number(subscription.total_amount);
    const paid = subscription.payments
      .filter(p => p.status === 'VALIDATED')
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const percent = total > 0 ? Math.round((paid / total) * 100) : 0;
    res.json({
      total,
      paid,
      remaining: total - paid,
      percent,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { subscribe, mySubscriptions, listByOffer, approveSubscription, rejectSubscription, getSubscriptionDetail, getRefundStatus };
