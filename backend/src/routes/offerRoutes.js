const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const { listOffers, getOffer, createOffer, updateOffer, deleteOffer } = require('../controllers/offerController');

/**
 * @swagger
 * tags:
 *   name: Offres
 *   description: Gestion des offres (cash, crédit, groupe)
 */

/**
 * @swagger
 * /api/offers:
 *   get:
 *     summary: Liste des offres actives
 *     tags: [Offres]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: mode
 *         schema:
 *           type: string
 *           enum: [CASH, FULL_END_MONTH, WEEKLY, CUSTOM]
 *         description: Filtrer par mode de paiement
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, active, closed]
 *         description: Filtrer par statut
 *     responses:
 *       200:
 *         description: Liste des offres
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Offer'
 */
router.get('/', listOffers);

/**
 * @swagger
 * /api/offers/{id}:
 *   get:
 *     summary: Détail d'une offre
 *     tags: [Offres]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200:
 *         description: Offre trouvée
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Offer'
 *       404:
 *         description: Offre non trouvée
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/:id', getOffer);

/**
 * @swagger
 * /api/offers:
 *   post:
 *     summary: Créer une offre (Admin)
 *     tags: [Offres]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [product_name, payment_mode, max_clients]
 *             properties:
 *               product_name:
 *                 type: string
 *                 example: "Boeuf entier 50kg"
 *               description:
 *                 type: string
 *               price_cash:
 *                 type: number
 *                 example: 250000
 *               price_credit:
 *                 type: number
 *                 example: 275000
 *               payment_mode:
 *                 type: string
 *                 enum: [CASH, FULL_END_MONTH, WEEKLY, CUSTOM]
 *               custom_schedule:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     week: { type: integer }
 *                     amount: { type: number }
 *               max_clients:
 *                 type: integer
 *                 example: 10
 *               due_date:
 *                 type: string
 *                 format: date
 *               is_group:
 *                 type: boolean
 *     responses:
 *       201:
 *         description: Offre créée
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Offer'
 *       401:
 *         description: Non authentifié
 *       403:
 *         description: Accès refusé (rôle admin requis)
 */
router.post('/', authenticate, requireAdmin, createOffer);

/**
 * @swagger
 * /api/offers/{id}:
 *   put:
 *     summary: Modifier une offre (Admin)
 *     tags: [Offres]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Offer'
 *     responses:
 *       200:
 *         description: Offre mise à jour
 *       404:
 *         description: Offre non trouvée
 */
router.put('/:id', authenticate, requireAdmin, updateOffer);

/**
 * @swagger
 * /api/offers/{id}:
 *   delete:
 *     summary: Supprimer une offre (Admin)
 *     tags: [Offres]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       204:
 *         description: Offre supprimée
 *       404:
 *         description: Offre non trouvée
 */
router.delete('/:id', authenticate, requireAdmin, deleteOffer);

module.exports = router;
