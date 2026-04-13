/**
 * authController.js
 * Gestion de l'authentification via Keycloak + OTP SMS.
 *
 * Flux inscription (3 étapes, aligné avec l'app mobile) :
 *  1. sendRegistrationOtp  → envoie OTP SMS au numéro (vérifie que le compte n'existe pas encore)
 *  2. verifyRegistrationOtp → vérifie l'OTP → stocke reg_verified:{phone} en Redis (TTL 15min)
 *  3. register              → crée le compte Keycloak + DB (nécessite phone vérifié)
 *
 * Flux connexion :
 *  login / refresh / logout
 *
 * Flux mot de passe oublié :
 *  forgotPassword → OTP SMS / resetPassword → vérifie OTP + reset Keycloak
 */

const { User, AuditLog } = require('../models');
const keycloakService = require('../services/keycloakService');
const smsService = require('../services/smsService');
const redis = require('../config/redis');
const { ROLES, TRUST_SCORE } = require('../config/constants');
const logger = require('../utils/logger');

const PHONE_REGEX = /^\+[1-9]\d{6,14}$/;  // Format E.164 : +221771234567
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL = 300;         // 5 minutes
const REG_VERIFIED_TTL = 900; // 15 minutes pour compléter l'inscription

function otpKey(phone) { return `otp:${phone}`; }
function otpAttemptsKey(phone) { return `otp_attempts:${phone}`; }
function regOtpKey(phone) { return `reg_otp:${phone}`; }
function regOtpAttemptsKey(phone) { return `reg_otp_attempts:${phone}`; }
function regVerifiedKey(phone) { return `reg_verified:${phone}`; }

// ---------- Validation ----------

function validatePhone(phone) {
  if (!phone) return 'Le numéro de téléphone est obligatoire';
  if (!PHONE_REGEX.test(phone)) return 'Format invalide. Attendu : +221771234567 (avec indicatif pays)';
  return null;
}

function validatePassword(password) {
  if (!password || password.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères';
  return null;
}

// ---------- Controllers ----------

/**
 * POST /api/auth/register/send-otp  — Étape 1
 * Envoie un OTP au numéro de téléphone pour vérification avant inscription.
 */
async function sendRegistrationOtp(req, res, next) {
  try {
    const { phone } = req.body;
    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });

    // Vérifier que le numéro n'est pas déjà enregistré
    const existing = await User.findOne({ where: { phone } });
    if (existing) return res.status(409).json({ error: 'Ce numéro de téléphone est déjà enregistré' });

    // Rate limit : max 3 envois par 15 min
    const attemptsKey = regOtpAttemptsKey(phone);
    const attempts = await redis.incr(attemptsKey);
    if (attempts === 1) await redis.expire(attemptsKey, 900);
    if (attempts > 3) {
      return res.status(429).json({ error: 'Trop de demandes. Réessayez dans 15 minutes.' });
    }

    // Générer et stocker l'OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await redis.setex(regOtpKey(phone), OTP_TTL, otp);

    await smsService.sendOtp(phone, otp);
    logger.info(`[Register] OTP envoyé : phone=${phone}`);
    if (process.env.NODE_ENV !== 'production') {
      logger.info(`[OTP-DEV] Code pour ${phone} : ${otp}`);
    }

    res.json({ message: 'Code de vérification envoyé par SMS.', expires_in: OTP_TTL });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/register/verify-otp  — Étape 2
 * Vérifie l'OTP reçu par SMS. Marque le numéro comme vérifié (Redis TTL 15min).
 */
async function verifyRegistrationOtp(req, res, next) {
  try {
    const { phone, otp } = req.body;
    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });
    if (!otp || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Code OTP invalide (6 chiffres attendus)' });
    }

    const storedOtp = await redis.get(regOtpKey(phone));
    if (!storedOtp) {
      return res.status(400).json({ error: 'Code expiré ou inexistant. Demandez un nouveau code.' });
    }
    if (storedOtp !== otp) {
      return res.status(400).json({ error: 'Code incorrect.' });
    }

    // Supprimer l'OTP (usage unique) et marquer le numéro comme vérifié
    await redis.del(regOtpKey(phone));
    await redis.setex(regVerifiedKey(phone), REG_VERIFIED_TTL, '1');

    logger.info(`[Register] Numéro vérifié : phone=${phone}`);
    res.json({ message: 'Numéro vérifié avec succès.', phone_verified: true });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/register  — Étape 3
 * Inscription complète : nom, email (optionnel), mot de passe, CGU.
 * Le numéro doit avoir été vérifié via verify-otp (clé Redis active).
 */
async function register(req, res, next) {
  try {
    const { name, phone, email, password, confirm_password, accept_terms, date_naissance } = req.body;
    // --- Validation date de naissance ---
    let birthDate = null;
    if (date_naissance) {
      birthDate = new Date(date_naissance);
      if (isNaN(birthDate.getTime())) {
        return res.status(400).json({ error: 'Date de naissance invalide' });
      }
      // Vérifier l'âge minimum (16 ans)
      const now = new Date();
      const age = now.getFullYear() - birthDate.getFullYear() - (now < new Date(now.getFullYear(), birthDate.getMonth(), birthDate.getDate()) ? 1 : 0);
      if (age < 16) {
        return res.status(400).json({ error: 'Vous devez avoir au moins 16 ans pour vous inscrire.' });
      }
    }

    // --- Validations ---
    if (!name || name.trim().length < 2)
      return res.status(400).json({ error: 'Le nom complet est obligatoire (min 2 caractères)' });

    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });

    if (email && !EMAIL_REGEX.test(email))
      return res.status(400).json({ error: 'Format email invalide' });

    const pwdErr = validatePassword(password);
    if (pwdErr) return res.status(400).json({ error: pwdErr });

    if (!confirm_password)
      return res.status(400).json({ error: 'La confirmation du mot de passe est obligatoire' });
    if (password !== confirm_password)
      return res.status(400).json({ error: 'Les mots de passe ne correspondent pas' });

    if (!accept_terms)
      return res.status(400).json({ error: 'Vous devez accepter les Conditions Générales d\'Utilisation' });

    // --- Vérifier que le numéro a été validé par OTP ---
    const phoneVerified = await redis.get(regVerifiedKey(phone));
    if (!phoneVerified) {
      return res.status(403).json({
        error: 'Numéro non vérifié. Veuillez compléter la vérification OTP avant de créer votre compte.',
      });
    }

    // --- Unicité ---
    const existingPhone = await User.findOne({ where: { phone } });
    if (existingPhone) return res.status(409).json({ error: 'Ce numéro de téléphone est déjà utilisé' });

    if (email) {
      const existingEmail = await User.findOne({ where: { email } });
      if (existingEmail) return res.status(409).json({ error: 'Cet email est déjà utilisé' });
    }

    // --- Créer le user dans Keycloak ---
    // Découper le nom complet en firstName/lastName pour Keycloak
    let firstName = name.trim();
    let lastName = '';
    if (firstName.includes(' ')) {
      const parts = firstName.split(' ');
      firstName = parts.shift();
      lastName = parts.join(' ');
    }

    let keycloakId;
    try {
      const { userId, adminToken } = await keycloakService.createUser(phone, password, {
        email: email || null,
        firstName,
        lastName,
      });
      keycloakId = userId;

      // Assigner explicitement le rôle CLIENT dans Keycloak
      await keycloakService.assignRole(keycloakId, 'FEED_CLIENT', adminToken);
      logger.info(`Rôle FEED_CLIENT assigné dans Keycloak : keycloak_id=${keycloakId}`);
    } catch (err) {
      if (err.response?.status === 409) {
        return res.status(409).json({ error: 'Ce numéro de téléphone est déjà enregistré' });
      }
      const kcDetail = err.response?.data ? JSON.stringify(err.response.data) : err.message;
      logger.error(`Erreur création Keycloak : ${kcDetail}`);
      return res.status(502).json({ error: 'Erreur lors de la création du compte. Réessayez.' });
    }

    // --- Créer le user en base locale ---
    // Concaténer firstName + lastName pour le champ name en base
    let fullName = firstName;
    if (lastName && lastName.length > 0) fullName += ' ' + lastName;
    const user = await User.create({
      keycloak_id: keycloakId,
      phone,
      email: email || null,
      name: fullName.trim(),
      date_naissance: birthDate ? birthDate.toISOString().slice(0, 10) : null,
      role: ROLES.USER,
      trust_score: TRUST_SCORE.INITIAL,
      credit_limit: 50000,
    });

    logger.info(`Nouveau compte créé : phone=${phone} keycloak_id=${keycloakId}`);

    // Nettoyer les clés Redis d'inscription
    await redis.del(regVerifiedKey(phone));
    await redis.del(regOtpAttemptsKey(phone));

    // Login automatique après inscription
    const tokens = await keycloakService.login(phone, password);

    res.status(201).json({
      user: { id: user.id, phone: user.phone, name: user.name, email: user.email || null, role: user.role, trust_score: user.trust_score },
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
      token_type: 'Bearer',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Connexion avec numéro de téléphone + mot de passe.
 */
async function login(req, res, next) {
  try {
    const { phone, password } = req.body;

    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });
    if (!password) return res.status(400).json({ error: 'Le mot de passe est obligatoire' });

    let tokens;
    try {
      tokens = await keycloakService.login(phone, password);
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) return res.status(401).json({ error: 'Numéro de téléphone ou mot de passe incorrect' });
      if (status === 400 && err.response?.data?.error === 'account_disabled') {
        return res.status(403).json({ error: 'Ce compte est désactivé. Contactez le support.' });
      }
      logger.error(`Erreur login Keycloak : ${err.message}`);
      return res.status(502).json({ error: 'Service d\'authentification indisponible. Réessayez.' });
    }

    // Récupérer ou créer le profil local (cas de première connexion après import)
    const kcUser = await keycloakService.findUserByPhone(phone);
    const [user] = await User.findOrCreate({
      where: { phone },
      defaults: {
        keycloak_id: kcUser?.id || null,
        phone,
        name: phone,
        role: ROLES.USER,
        trust_score: TRUST_SCORE.INITIAL,
      },
    });

    if (user.is_blocked) {
      return res.status(403).json({ error: 'Votre compte est bloqué. Contactez un administrateur.' });
    }

    logger.info(`[Login] Succès : user=${user.id} phone=${user.phone}`);
    res.json({
      user: { id: user.id, phone: user.phone, name: user.name, email: user.email || null, role: user.role, trust_score: user.trust_score },
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
      token_type: 'Bearer',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/refresh
 * Renouvelle l'access_token avec un refresh_token valide.
 */
async function refresh(req, res, next) {
  try {
    const { refresh_token } = req.body;
    if (!refresh_token) return res.status(400).json({ error: 'refresh_token obligatoire' });

    let tokens;
    try {
      tokens = await keycloakService.refreshToken(refresh_token);
    } catch (err) {
      return res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    }

    res.json({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
      token_type: 'Bearer',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout
 * Invalide le refresh_token côté Keycloak.
 */
async function logout(req, res, next) {
  try {
    const { refresh_token } = req.body;
    if (!refresh_token) return res.status(400).json({ error: 'refresh_token obligatoire' });

    try {
      await keycloakService.logout(refresh_token);
    } catch (err) {
      // On ignore les erreurs de logout (token déjà expiré, etc.)
      logger.debug(`Logout Keycloak (ignoré) : ${err.message}`);
    }

    logger.info(`[Logout] Succès`);
    res.json({ success: true, message: 'Déconnecté avec succès' });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/forgot-password
 * Envoie un OTP SMS au numéro fourni si le compte existe.
 * Réponse toujours 200 pour ne pas exposer l'existence des comptes.
 */
async function forgotPassword(req, res, next) {
  try {
    const { phone } = req.body;
    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });

    // Anti-brute force : max 3 demandes par 15 min
    const attemptsKey = otpAttemptsKey(phone);
    const attempts = await redis.incr(attemptsKey);
    if (attempts === 1) await redis.expire(attemptsKey, 900); // 15 min
    if (attempts > 3) {
      return res.status(429).json({ error: 'Trop de demandes. Réessayez dans 15 minutes.' });
    }

    // Vérifier l'existence du compte (sans révéler le résultat à l'utilisateur)
    const exists = await User.findOne({ where: { phone } });
    if (!exists) {
      // Délai artificiel pour éviter le timing attack
      await new Promise(r => setTimeout(r, 300));
      return res.json({ message: 'Si ce numéro est enregistré, vous recevrez un SMS avec un code.' });
    }

    // Générer OTP 6 chiffres
    const otp = String(Math.floor(100000 + Math.random() * 900000));

    // Stocker dans Redis (TTL 5 min)
    await redis.setex(otpKey(phone), OTP_TTL, otp);

    // Envoyer SMS
    await smsService.sendOtp(phone, otp);

    logger.info(`OTP envoyé pour reset : phone=${phone}`);
    if (process.env.NODE_ENV !== 'production') {
      logger.info(`[OTP-DEV] Code reset pour ${phone} : ${otp}`);
    }
    res.json({ message: 'Si ce numéro est enregistré, vous recevrez un SMS avec un code.' });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/reset-password
 * Vérifie l'OTP et réinitialise le mot de passe.
 * Body : { phone, otp, new_password }
 */
async function resetPassword(req, res, next) {
  try {
    const { phone, otp, new_password } = req.body;

    const phoneErr = validatePhone(phone);
    if (phoneErr) return res.status(400).json({ error: phoneErr });
    if (!otp || !/^\d{6}$/.test(otp)) return res.status(400).json({ error: 'Code OTP invalide (6 chiffres attendus)' });
    const pwdErr = validatePassword(new_password);
    if (pwdErr) return res.status(400).json({ error: pwdErr });

    // Vérifier l'OTP depuis Redis
    const storedOtp = await redis.get(otpKey(phone));
    if (!storedOtp) return res.status(400).json({ error: 'Code expiré ou inexistant. Demandez un nouveau code.' });
    if (storedOtp !== otp) return res.status(400).json({ error: 'Code incorrect.' });

    // Trouver le user Keycloak
    const kcUser = await keycloakService.findUserByPhone(phone);
    if (!kcUser) return res.status(404).json({ error: 'Compte introuvable.' });

    // Réinitialiser dans Keycloak
    await keycloakService.resetPassword(kcUser.id, new_password);

    // Supprimer l'OTP (usage unique)
    await redis.del(otpKey(phone));

    // Journaliser
    const user = await User.findOne({ where: { phone } });
    if (user) {
      await AuditLog.create({
        user_id: user.id,
        action: 'PASSWORD_RESET',
        entity_type: 'User',
        entity_id: user.id,
        details: { phone },
      });
    }

    logger.info(`Mot de passe réinitialisé : phone=${phone}`);
    res.json({ success: true, message: 'Mot de passe réinitialisé avec succès. Vous pouvez vous connecter.' });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/change-password
 * Changer son propre mot de passe (authentifié).
 * Body : { current_password, new_password }
 */
async function changePassword(req, res, next) {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password) return res.status(400).json({ error: 'Mot de passe actuel obligatoire' });
    const pwdErr = validatePassword(new_password);
    if (pwdErr) return res.status(400).json({ error: pwdErr });

    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    // Vérifier le mot de passe actuel en tentant un login
    try {
      await keycloakService.login(user.phone, current_password);
    } catch (err) {
      return res.status(401).json({ error: 'Mot de passe actuel incorrect' });
    }

    await keycloakService.resetPassword(req.user.id, new_password);

    logger.info(`Mot de passe changé : user=${user.id}`);
    res.json({ success: true, message: 'Mot de passe modifié avec succès.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { sendRegistrationOtp, verifyRegistrationOtp, register, login, refresh, logout, forgotPassword, resetPassword, changePassword };
