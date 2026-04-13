const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { ROLES } = require('../config/constants');
const { authenticate } = require('../middleware/auth');
const {
  sendRegistrationOtp, verifyRegistrationOtp,
  register, login, refresh, logout,
  forgotPassword, resetPassword, changePassword,
} = require('../controllers/authController');

/**
 * @swagger
 * tags:
 *   name: Authentification
 *   description: Inscription, connexion, gestion du mot de passe (téléphone + indicatif pays)
 */

// ─── Inscription (3 étapes) ──────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/register/send-otp:
 *   post:
 *     summary: "Étape 1 — Envoyer un code OTP par SMS pour vérifier le numéro"
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221783703310"
 *                 description: "Numéro avec indicatif pays (E.164)"
 *     responses:
 *       200:
 *         description: OTP envoyé par SMS
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 expires_in: { type: integer, example: 300 }
 *       400:
 *         description: Format de numéro invalide
 *       409:
 *         description: Numéro déjà enregistré
 *       429:
 *         description: Trop de tentatives
 */
router.post('/register/send-otp', sendRegistrationOtp);

/**
 * @swagger
 * /api/auth/register/verify-otp:
 *   post:
 *     summary: "Étape 2 — Vérifier le code OTP reçu par SMS"
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, otp]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221783703310"
 *               otp:
 *                 type: string
 *                 example: "482913"
 *                 description: "Code à 6 chiffres reçu par SMS"
 *     responses:
 *       200:
 *         description: Numéro vérifié — procéder à l'étape 3
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message: { type: string }
 *                 phone_verified: { type: boolean, example: true }
 *       400:
 *         description: Code invalide ou expiré
 */
router.post('/register/verify-otp', verifyRegistrationOtp);

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: "Étape 3 — Compléter l'inscription (profil + mot de passe)"
 *     description: "Le numéro doit avoir été vérifié via /register/verify-otp au préalable."
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, phone, password, confirm_password, accept_terms]
 *             properties:
 *               name:
 *                 type: string
 *                 example: "Jean Diop"
 *               phone:
 *                 type: string
 *                 example: "+221783703310"
 *                 description: "Même numéro que celui vérifié à l'étape 2"
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "jean@email.com"
 *                 description: "Email optionnel"
 *               password:
 *                 type: string
 *                 minLength: 6
 *                 example: "MonMotDePasse1!"
 *               confirm_password:
 *                 type: string
 *                 example: "MonMotDePasse1!"
 *               accept_terms:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       201:
 *         description: Compte créé + tokens de connexion
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       400:
 *         description: Paramètre manquant ou invalide
 *       403:
 *         description: Numéro non vérifié (étape 2 manquante ou expirée)
 *       409:
 *         description: Numéro ou email déjà enregistré
 */
router.post('/register', register);

// ─── Connexion ────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Se connecter (numéro de téléphone + mot de passe)
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, password]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221771234567"
 *               password:
 *                 type: string
 *                 example: "MonMotDePasse1!"
 *     responses:
 *       200:
 *         description: Connexion réussie
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Numéro ou mot de passe incorrect
 *       403:
 *         description: Compte bloqué
 */
router.post('/login', login);

// ─── Refresh token ────────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Renouveler l'access_token avec un refresh_token
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refresh_token]
 *             properties:
 *               refresh_token:
 *                 type: string
 *     responses:
 *       200:
 *         description: Nouveau access_token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Session expirée
 */
router.post('/refresh', refresh);

// ─── Déconnexion ──────────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Se déconnecter (invalide le refresh_token)
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refresh_token]
 *             properties:
 *               refresh_token:
 *                 type: string
 *     responses:
 *       200:
 *         description: Déconnecté avec succès
 */
router.post('/logout', logout);

// ─── Mot de passe oublié ──────────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/forgot-password:
 *   post:
 *     summary: Demander un code OTP de réinitialisation par SMS
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221771234567"
 *     responses:
 *       200:
 *         description: SMS envoyé (réponse identique que le numéro existe ou non)
 *       400:
 *         description: Format de numéro invalide
 *       429:
 *         description: Trop de tentatives (max 3 par 15 min)
 */
router.post('/forgot-password', forgotPassword);

// ─── Réinitialisation mot de passe ───────────────────────────────────────────

/**
 * @swagger
 * /api/auth/reset-password:
 *   post:
 *     summary: Réinitialiser le mot de passe avec le code OTP reçu par SMS
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, otp, new_password]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221771234567"
 *               otp:
 *                 type: string
 *                 example: "482913"
 *                 description: Code à 6 chiffres reçu par SMS
 *               new_password:
 *                 type: string
 *                 minLength: 8
 *                 example: "NouveauMotDePasse1!"
 *     responses:
 *       200:
 *         description: Mot de passe réinitialisé avec succès
 *       400:
 *         description: OTP invalide, expiré ou paramètre manquant
 *       404:
 *         description: Compte introuvable
 */
router.post('/reset-password', resetPassword);

// ─── Changement de mot de passe (authentifié) ────────────────────────────────

/**
 * @swagger
 * /api/auth/change-password:
 *   post:
 *     summary: Changer son mot de passe (utilisateur connecté)
 *     tags: [Authentification]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [current_password, new_password]
 *             properties:
 *               current_password:
 *                 type: string
 *               new_password:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Mot de passe modifié
 *       401:
 *         description: Mot de passe actuel incorrect
 */
router.post('/change-password', authenticate, changePassword);

// ─── Dev only ─────────────────────────────────────────────────────────────────

/**
 * @swagger
 * /api/auth/token-dev:
 *   post:
 *     summary: Générer un token de test (dev uniquement)
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221771234567"
 *               role:
 *                 type: string
 *                 enum: [user, admin]
 *                 default: user
 *     responses:
 *       200:
 *         description: Token HS256 de test
 *       404:
 *         description: Non disponible en production
 */
router.post('/token-dev', (req, res) => {
  if (process.env.NODE_ENV !== 'development') {
    return res.status(404).json({ error: 'Non disponible en production' });
  }
  const { phone, role } = req.body;
  if (!phone) return res.status(400).json({ error: 'Le champ "phone" est obligatoire (ex: +221771234567)' });
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) return res.status(400).json({ error: 'Format invalide. Attendu : +221XXXXXXXXX' });

  const assignedRole = role === 'admin' ? ROLES.ADMIN : ROLES.USER;
  const token = jwt.sign(
    {
      sub: `dev-${phone.replace(/\+/g, '')}`,
      preferred_username: phone,
      phone,
      role: assignedRole,
      roles: assignedRole === ROLES.ADMIN ? ['FEED_ADMIN', 'FEED_CLIENT'] : ['FEED_CLIENT'],
    },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '24h' }
  );
  res.json({ access_token: token, token_type: 'Bearer', expires_in: 86400, phone, role: assignedRole });
});

/**
 * @swagger
 * /api/auth/keycloak-info:
 *   get:
 *     summary: Informations de connexion Keycloak
 *     tags: [Authentification]
 *     security: []
 *     responses:
 *       200:
 *         description: URLs et paramètres Keycloak
 */
router.get('/keycloak-info', (req, res) => {
  const base = `${process.env.KEYCLOAK_URL}/realms/${process.env.KEYCLOAK_REALM}`;
  res.json({
    realm: process.env.KEYCLOAK_REALM,
    token_endpoint: `${base}/protocol/openid-connect/token`,
    jwks_uri: `${base}/protocol/openid-connect/certs`,
    admin_console: `${process.env.KEYCLOAK_URL}/admin`,
    clients: { backend: process.env.KEYCLOAK_CLIENT_ID, mobile: 'feed-mobile' },
    roles: ['FEED_ADMIN', 'FEED_CLIENT'],
    phone_format: '+221XXXXXXXXX (indicatif pays + numéro local)',
  });
});

module.exports = router;


/**
 * @swagger
 * tags:
 *   name: Authentification
 *   description: Tokens de développement et informations d'authentification
 */

/**
 * @swagger
 * /api/auth/token-dev:
 *   post:
 *     summary: Générer un token de test (dev uniquement)
 *     description: |
 *       Génère un JWT HS256 compatible avec le middleware d'authentification.
 *       **Disponible uniquement en NODE_ENV=development.**
 *       En production, utilisez les tokens Keycloak (realm: feed_credit).
 *     tags: [Authentification]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone]
 *             properties:
 *               phone:
 *                 type: string
 *                 example: "+221771234567"
 *                 description: "Numéro avec indicatif pays"
 *               role:
 *                 type: string
 *                 enum: [user, admin]
 *                 default: user
 *     responses:
 *       200:
 *         description: Token généré
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 access_token: { type: string }
 *                 token_type: { type: string, example: Bearer }
 *                 expires_in: { type: integer, example: 86400 }
 *       400:
 *         description: Paramètre manquant
 *       404:
 *         description: Non disponible en production
 */
router.post('/token-dev', (req, res) => {
  if (process.env.NODE_ENV !== 'development') {
    return res.status(404).json({ error: 'Non disponible en production' });
  }

  const { phone, role } = req.body;
  if (!phone) {
    return res.status(400).json({ error: 'Le champ "phone" est obligatoire (ex: +221771234567)' });
  }
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
    return res.status(400).json({ error: 'Format invalide. Attendu : +221XXXXXXXXX' });
  }

  const assignedRole = role === 'admin' ? ROLES.ADMIN : ROLES.USER;

  const payload = {
    sub: `dev-${phone.replace(/\+/g, '')}`,
    preferred_username: phone,
    phone,
    role: assignedRole,
    // Simuler les roles Keycloak pour compatibilité
    roles: assignedRole === ROLES.ADMIN ? ['FEED_ADMIN', 'FEED_CLIENT'] : ['FEED_CLIENT'],
  };

  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '24h',
  });

  res.json({
    access_token: token,
    token_type: 'Bearer',
    expires_in: 86400,
    phone,
    role: assignedRole,
  });
});

/**
 * @swagger
 * /api/auth/keycloak-info:
 *   get:
 *     summary: Informations de connexion Keycloak
 *     tags: [Authentification]
 *     security: []
 *     responses:
 *       200:
 *         description: URLs et paramètres Keycloak
 */
router.get('/keycloak-info', (req, res) => {
  const base = `${process.env.KEYCLOAK_URL}/realms/${process.env.KEYCLOAK_REALM}`;
  res.json({
    realm: process.env.KEYCLOAK_REALM,
    token_endpoint: `${base}/protocol/openid-connect/token`,
    jwks_uri: `${base}/protocol/openid-connect/certs`,
    admin_console: `${process.env.KEYCLOAK_URL}/admin`,
    clients: {
      backend: process.env.KEYCLOAK_CLIENT_ID,
      mobile: 'feed-mobile',
    },
    roles: ['FEED_ADMIN', 'FEED_CLIENT'],
    phone_format: '+221XXXXXXXXX (indicatif pays + numéro)',
  });
});

module.exports = router;
