const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const { getMe, toggleBlock, adjustScore, updateProfile, deleteUser } = require('../controllers/userController');

/**
 * @swagger
 * tags:
 *   name: Utilisateurs
 *   description: Gestion du profil utilisateur et score de confiance
 */

/**
 * @swagger
 * /api/users/me:
 *   get:
 *     summary: Profil de l'utilisateur connecté
 *     tags: [Utilisateurs]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profil utilisateur
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 */
router.get('/me', authenticate, getMe);

/**
 * @swagger
 * /api/users/me:
 *   put:
 *     summary: Mettre à jour son profil (nom, email)
 *     tags: [Utilisateurs]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: "Mamadou Diallo"
 *               email:
 *                 type: string
 *                 format: email
 *                 nullable: true
 *                 example: "mamadou@email.com"
 *     responses:
 *       200:
 *         description: Profil mis à jour
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       400:
 *         description: Données invalides
 *       409:
 *         description: Email déjà utilisé
 */
router.put('/me', authenticate, updateProfile);

/**
 * @swagger
 * /api/users/{id}/block:
 *   put:
 *     summary: Bloquer / débloquer un utilisateur (Admin)
 *     tags: [Utilisateurs]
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
 *             type: object
 *             required: [is_blocked]
 *             properties:
 *               is_blocked: { type: boolean }
 *     responses:
 *       200:
 *         description: Statut mis à jour
 *       404:
 *         description: Utilisateur non trouvé
 */
router.put('/:id/block', authenticate, requireAdmin, toggleBlock);

/**
 * @swagger
 * /api/users/{id}/score:
 *   put:
 *     summary: Ajuster manuellement le score de confiance (Admin)
 *     tags: [Utilisateurs]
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
 *             type: object
 *             required: [delta]
 *             properties:
 *               delta:
 *                 type: integer
 *                 description: Valeur à ajouter (positive ou négative)
 *                 example: -10
 *               reason:
 *                 type: string
 *                 example: "Retard de paiement"
 *     responses:
 *       200:
 *         description: Score mis à jour
 */
router.put('/:id/score', authenticate, requireAdmin, adjustScore);

/**
 * @swagger
 * /api/users/{id}:
 *   delete:
 *     summary: Supprimer un utilisateur (Admin) – DB + Keycloak
 *     tags: [Utilisateurs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       204:
 *         description: Utilisateur supprimé
 *       404:
 *         description: Utilisateur non trouvé
 */
router.delete('/:id', authenticate, requireAdmin, deleteUser);

module.exports = router;
