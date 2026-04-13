const { Offer, User } = require('../models');
const { OFFER_STATUS } = require('../config/constants');
const logger = require('../utils/logger');

/**
 * GET /api/offers
 * Retourne les offres actives (public) avec filtres optionnels.
 */
async function listOffers(req, res, next) {
  try {
    const { mode, status } = req.query;
    const where = {};
    if (mode) where.payment_mode = mode;
    // Par défaut on n'expose que les offres actives aux non-admins
    if (status) {
      where.status = status;
    } else if (!req.user || req.user.role !== 'admin') {
      where.status = OFFER_STATUS.ACTIVE;
    }

    const offers = await Offer.findAll({
      where,
      include: [{ model: User, as: 'creator', attributes: ['id', 'name'] }],
      order: [['created_at', 'DESC']],
    });
    res.json(offers);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/offers/:id
 */
async function getOffer(req, res, next) {
  try {
    const offer = await Offer.findByPk(req.params.id, {
      include: [{ model: User, as: 'creator', attributes: ['id', 'name'] }],
    });
    if (!offer) return res.status(404).json({ error: 'Offre introuvable' });
    res.json(offer);
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/offers  — Admin uniquement
 */
async function createOffer(req, res, next) {
  try {
    const { product_name, description, price_cash, price_credit, payment_mode,
            custom_schedule, max_clients, due_date, is_group } = req.body;

    if (!product_name || !payment_mode) {
      return res.status(400).json({ error: 'product_name et payment_mode sont obligatoires' });
    }
    if (payment_mode === 'CUSTOM' && (!Array.isArray(custom_schedule) || custom_schedule.length === 0)) {
      return res.status(400).json({ error: 'custom_schedule requis pour le mode CUSTOM' });
    }

    // Retrouve le User admin en base depuis son keycloak_id
    const creator = await User.findOne({ where: { keycloak_id: req.user.id } });
    const createdById = creator?.id ?? null;

    const offer = await Offer.create({
      product_name,
      description: description || null,
      price_cash: price_cash ?? null,
      price_credit: price_credit ?? null,
      payment_mode,
      custom_schedule: custom_schedule || null,
      max_clients: max_clients || 10,
      due_date: due_date || null,
      is_group: is_group || false,
      status: OFFER_STATUS.DRAFT,
      created_by: createdById,
    });

    logger.info(`Offre créée : id=${offer.id} par user=${req.user.id}`);
    res.status(201).json(offer);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/offers/:id  — Admin uniquement
 */
async function updateOffer(req, res, next) {
  try {
    const offer = await Offer.findByPk(req.params.id);
    if (!offer) return res.status(404).json({ error: 'Offre introuvable' });

    if (offer.status === OFFER_STATUS.CLOSED) {
      return res.status(400).json({ error: 'Une offre clôturée ne peut pas être modifiée' });
    }

    const allowedFields = ['product_name', 'description', 'price_cash', 'price_credit',
      'payment_mode', 'custom_schedule', 'max_clients', 'due_date', 'is_group', 'status'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    await offer.update(updates);
    logger.info(`Offre mise à jour : id=${offer.id}`);
    res.json(offer);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/offers/:id  — Admin uniquement (uniquement si statut draft)
 */
async function deleteOffer(req, res, next) {
  try {
    const offer = await Offer.findByPk(req.params.id);
    if (!offer) return res.status(404).json({ error: 'Offre introuvable' });

    if (offer.status !== OFFER_STATUS.DRAFT) {
      return res.status(400).json({ error: 'Seules les offres en brouillon peuvent être supprimées' });
    }

    await offer.destroy();
    logger.info(`Offre supprimée : id=${req.params.id}`);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = { listOffers, getOffer, createOffer, updateOffer, deleteOffer };
