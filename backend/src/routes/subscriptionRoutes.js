/**
 * @swagger
 * /api/subscriptions/{id}:
 *   get:
 *     summary: Détail d'une souscription (commande)
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID de la souscription
 *     responses:
 *       200:
 *         description: Détail de la souscription
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Subscription'
 *       404:
 *         description: Souscription introuvable
 */

/**
 * @swagger
 * /api/subscriptions/{id}/refund:
 *   get:
 *     summary: Statut de remboursement d'une souscription
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID de la souscription
 *     responses:
 *       200:
 *         description: Statut de remboursement
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: number
 *                   example: 88000
 *                 paid:
 *                   type: number
 *                   example: 88000
 *                 remaining:
 *                   type: number
 *                   example: 0
 *                 percent:
 *                   type: integer
 *                   example: 100
 *       404:
 *         description: Souscription introuvable
 */
const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const { subscribe, mySubscriptions, listByOffer, approveSubscription, rejectSubscription, getSubscriptionDetail, getRefundStatus } = require('../controllers/subscriptionController');
// Détail d'une commande/souscription
router.get('/:id', authenticate, getSubscriptionDetail);

// Statut de remboursement d'une souscription
router.get('/:id/refund', authenticate, getRefundStatus);

/**
 * @swagger
 * tags:
 *   name: Souscriptions
 *   description: Gestion des souscriptions aux offres
 */

/**
 * @swagger
 * /api/subscriptions:
 *   post:
 *     summary: Souscrire à une offre
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [offer_id]
 *             properties:
 *               offer_id:
 *                 type: integer
 *                 example: 1
 *     responses:
 *       201:
 *         description: Souscription créée (statut pending)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Subscription'
 *       400:
 *         description: Offre complète ou déjà souscrite
 *       401:
 *         description: Non authentifié
 */
router.post('/', authenticate, subscribe);

/**
 * @swagger
 * /api/subscriptions/my:
 *   get:
 *     summary: Mes souscriptions
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Liste des souscriptions de l'utilisateur connecté
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Subscription'
 */
router.get('/my', authenticate, mySubscriptions);

/**
 * @swagger
 * /api/subscriptions/{offerId}:
 *   get:
 *     summary: Liste des souscripteurs d'une offre (Admin)
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: offerId
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Liste des souscriptions
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Subscription'
 */
router.get('/:offerId', authenticate, requireAdmin, listByOffer);

/**
 * @swagger
 * /api/subscriptions/{id}/approve:
 *   put:
 *     summary: Approuver une souscription (Admin)
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Souscription approuvée
 *       404:
 *         description: Souscription non trouvée
 */
router.put('/:id/approve', authenticate, requireAdmin, approveSubscription);

/**
 * @swagger
 * /api/subscriptions/{id}/reject:
 *   put:
 *     summary: Rejeter une souscription (Admin)
 *     tags: [Souscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 example: "Score de confiance insuffisant"
 *     responses:
 *       200:
 *         description: Souscription rejetée
 */
router.put('/:id/reject', authenticate, requireAdmin, rejectSubscription);

module.exports = router;
