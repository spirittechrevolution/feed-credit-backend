const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const { initiatePayment, paymentCallback, validatePayment, paymentStats } = require('../controllers/paymentController');

/**
 * @swagger
 * tags:
 *   name: Paiements
 *   description: Gestion des paiements (Wave, Orange Money, manuel)
 */

/**
 * @swagger
 * /api/payments/initiate:
 *   post:
 *     summary: Initier un paiement
 *     tags: [Paiements]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [subscription_id, method]
 *             properties:
 *               subscription_id:
 *                 type: integer
 *                 example: 1
 *               method:
 *                 type: string
 *                 enum: [wave, orange, manual]
 *               schedule_index:
 *                 type: integer
 *                 description: Index de l'échéance à payer (0-based)
 *                 example: 0
 *     responses:
 *       200:
 *         description: Paiement initié — retourne l'URL de redirection Wave/Orange
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 payment_id: { type: integer }
 *                 redirect_url: { type: string }
 *       400:
 *         description: Souscription non valide ou déjà payée
 *       401:
 *         description: Non authentifié
 */
router.post('/initiate', authenticate, initiatePayment);

/**
 * @swagger
 * /api/payments/callback:
 *   post:
 *     summary: Webhook Wave/Orange Money (callback de paiement)
 *     tags: [Paiements]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               transaction_id: { type: string }
 *               status: { type: string }
 *               amount: { type: number }
 *     responses:
 *       200:
 *         description: Callback traité
 *       400:
 *         description: Payload invalide
 */
router.post('/callback', paymentCallback);

/**
 * @swagger
 * /api/payments/{id}/validate:
 *   put:
 *     summary: Valider manuellement un paiement (Admin)
 *     tags: [Paiements]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Paiement validé
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Payment'
 *       404:
 *         description: Paiement non trouvé
 */
router.put('/:id/validate', authenticate, requireAdmin, validatePayment);

/**
 * @swagger
 * /api/payments/stats:
 *   get:
 *     summary: Statistiques paiements (Admin)
 *     tags: [Paiements]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: KPIs paiements
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total_encours: { type: number }
 *                 total_encaisse: { type: number }
 *                 total_retard: { type: number }
 *                 count_late: { type: integer }
 */
router.get('/stats', authenticate, requireAdmin, paymentStats);

module.exports = router;
