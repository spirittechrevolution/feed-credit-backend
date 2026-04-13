const { User, Subscription, AuditLog } = require('../models');
const { TRUST_SCORE, ROLES } = require('../config/constants');
const keycloakService = require('../services/keycloakService');
const logger = require('../utils/logger');

/**
 * GET /api/users/me
 * Retourne le profil de l'utilisateur connecté.
 * Si le user n'existe pas encore en base, il est créé (premier login).
 */
async function getMe(req, res, next) {
  try {
    const [user] = await User.findOrCreate({
      where: { keycloak_id: req.user.id },
      defaults: {
        keycloak_id: req.user.id,
        phone: req.user.phone || `+221${Date.now()}`,
        name: req.user.name || 'Utilisateur',
        role: req.user.role || ROLES.USER,
        trust_score: TRUST_SCORE.INITIAL,
      },
    });

    // Récupérer les rôles Keycloak
    let keycloak_roles = [];
    try {
      keycloak_roles = await keycloakService.getUserRoles(user.keycloak_id);
    } catch (e) {
      logger.warn(`[Keycloak] Impossible de récupérer les rôles pour ${user.keycloak_id}: ${e.message}`);
    }

    const userObj = user.toJSON();
    userObj.keycloak_roles = keycloak_roles;
    res.json(userObj);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/users/:id/block  — Admin
 * Bloque ou débloque un utilisateur.
 * Body : { blocked: true|false, reason? }
 */
async function toggleBlock(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    const { blocked, reason } = req.body;
    if (typeof blocked !== 'boolean') {
      return res.status(400).json({ error: 'Le champ "blocked" (boolean) est obligatoire' });
    }

    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });

    if (blocked && !user.is_blocked) {
      // Appliquer la pénalité de score lors d'un blocage
      await user.update({
        is_blocked: true,
        trust_score: Math.max(user.trust_score + TRUST_SCORE.BLOCK_PENALTY, -100),
      });
    } else {
      await user.update({ is_blocked: blocked });
    }

    // Synchroniser l'état enabled dans Keycloak
    if (user.keycloak_id) {
      try {
        await keycloakService.updateUser(user.keycloak_id, { enabled: !blocked });
      } catch (kcErr) {
        logger.error(`[Keycloak Sync] Impossible de sync block pour ${user.keycloak_id}: ${kcErr.message}`);
      }
    }

    // Journaliser l'action
    await AuditLog.create({
      user_id: admin?.id ?? null,
      action: blocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED',
      entity_type: 'User',
      entity_id: user.id,
      details: { reason: reason || null, new_score: user.trust_score },
    });

    logger.info(`Utilisateur ${blocked ? 'bloqué' : 'débloqué'} : id=${user.id} par admin=${req.user.id}`);
    res.json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/users/:id/score  — Admin
 * Ajuste manuellement le score de confiance d'un utilisateur.
 * Body : { delta: number, reason?: string }
 * Exemple : { delta: +10, reason: "Paiement anticipé" }
 */
async function adjustScore(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    const { delta, reason } = req.body;
    if (typeof delta !== 'number' || !Number.isInteger(delta)) {
      return res.status(400).json({ error: 'Le champ "delta" (entier) est obligatoire' });
    }
    if (Math.abs(delta) > 100) {
      return res.status(400).json({ error: 'delta ne peut pas dépasser ±100 en une seule opération' });
    }

    const oldScore = user.trust_score;
    const newScore = Math.max(-100, Math.min(100, oldScore + delta));
    await user.update({ trust_score: newScore });

    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });
    await AuditLog.create({
      user_id: admin?.id ?? null,
      action: 'SCORE_ADJUSTED',
      entity_type: 'User',
      entity_id: user.id,
      details: { delta, old_score: oldScore, new_score: newScore, reason: reason || null },
    });

    // Vérifier le seuil de blocage automatique
    if (newScore <= TRUST_SCORE.BLOCK_THRESHOLD && !user.is_blocked) {
      await user.update({ is_blocked: true });
      logger.warn(`Utilisateur bloqué automatiquement (score ${newScore}) : id=${user.id}`);
    }

    logger.info(`Score ajusté : user=${user.id} ${oldScore} → ${newScore}`);
    res.json({ user: await user.reload(), old_score: oldScore, new_score: newScore });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/users/me
 * Mise à jour du profil de l'utilisateur connecté.
 * Synchronise les champs modifiés dans Keycloak.
 * Body : { name?, email? }
 */
async function updateProfile(req, res, next) {
  try {
    const user = await User.findOne({ where: { keycloak_id: req.user.id } });
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    const { name, email } = req.body;
    const updates = {};
    const kcUpdates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Le nom doit contenir au moins 2 caractères' });
      }
      // Découper le nom complet en firstName/lastName
      let firstName = name.trim();
      let lastName = '';
      if (firstName.includes(' ')) {
        const parts = firstName.split(' ');
        firstName = parts.shift();
        lastName = parts.join(' ');
      }
      updates.name = lastName ? `${firstName} ${lastName}` : firstName;
      kcUpdates.firstName = firstName;
      kcUpdates.lastName = lastName;
    }

    if (email !== undefined) {
      if (email !== null && email !== '') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          return res.status(400).json({ error: 'Format d\'email invalide' });
        }
        // Vérifier l'unicité de l'email (exclure l'utilisateur courant)
        const existing = await User.findOne({ where: { email } });
        if (existing && existing.id !== user.id) {
          return res.status(409).json({ error: 'Cet email est déjà utilisé' });
        }
        updates.email = email;
        kcUpdates.email = email;
      } else {
        updates.email = null;
        kcUpdates.email = '';
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Aucun champ à mettre à jour (name, email)' });
    }

    await user.update(updates);

    // Synchroniser avec Keycloak
    if (user.keycloak_id && Object.keys(kcUpdates).length > 0) {
      try {
        await keycloakService.updateUser(user.keycloak_id, kcUpdates);
      } catch (kcErr) {
        logger.error(`[Keycloak Sync] Impossible de sync profil pour ${user.keycloak_id}: ${kcErr.message}`);
      }
    }

    await AuditLog.create({
      user_id: user.id,
      action: 'PROFILE_UPDATED',
      entity_type: 'User',
      entity_id: user.id,
      details: { updated_fields: Object.keys(updates) },
    });

    logger.info(`Profil mis à jour : user=${user.id}`);
    res.json(await user.reload());
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/users/:id  — Admin
 * Supprime un utilisateur de la base de données ET de Keycloak.
 */
async function deleteUser(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable' });

    const keycloakId = user.keycloak_id;

    // Supprimer de la base de données
    await user.destroy();

    // Synchroniser la suppression avec Keycloak
    if (keycloakId) {
      try {
        await keycloakService.deleteUser(keycloakId);
      } catch (kcErr) {
        logger.error(`[Keycloak Sync] Impossible de supprimer ${keycloakId} de Keycloak: ${kcErr.message}`);
        // Ne pas échouer la réponse — l'utilisateur est déjà supprimé de la DB
      }
    }

    const admin = await User.findOne({ where: { keycloak_id: req.user.id } });
    await AuditLog.create({
      user_id: admin?.id ?? null,
      action: 'USER_DELETED',
      entity_type: 'User',
      entity_id: user.id,
      details: { phone: user.phone, keycloak_id: keycloakId },
    });

    logger.info(`Utilisateur supprimé : id=${user.id} keycloak_id=${keycloakId} par admin=${req.user.id}`);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, toggleBlock, adjustScore, updateProfile, deleteUser };
