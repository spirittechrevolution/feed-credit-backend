const jwt = require('jsonwebtoken');
const jwksRsa = require('jwks-rsa');
const logger = require('../utils/logger');

// Client JWKS — récupère les clés publiques de Keycloak (mis en cache 10 min)
const jwksClient = jwksRsa({
  jwksUri: `${process.env.KEYCLOAK_URL}/realms/${process.env.KEYCLOAK_REALM}/protocol/openid-connect/certs`,
  cache: true,
  cacheMaxEntries: 5,
  cacheMaxAge: 600000,
  rateLimit: true,
  jwksRequestsPerMinute: 10,
});

function getSigningKey(header, callback) {
  jwksClient.getSigningKey(header.kid, (err, key) => {
    if (err) return callback(err);
    callback(null, key.getPublicKey());
  });
}

/**
 * Extrait req.user depuis le payload JWT normalisé.
 * - roles Keycloak : FEED_ADMIN → 'admin', FEED_CLIENT → 'user'
 * - phone : payload.phone  OU  payload.preferred_username (Keycloak username = numéro de téléphone)
 */
function extractUser(payload) {
  const roles = payload.roles || payload.realm_access?.roles || [];
  let role = 'user';
  if (Array.isArray(roles) && roles.includes('FEED_ADMIN')) role = 'admin';
  else if (typeof payload.role === 'string') role = payload.role; // compat token-dev

  return {
    id: payload.sub || payload.id,
    keycloak_id: payload.sub || payload.keycloak_id || null,
    role,
    // Le username Keycloak est le numéro de téléphone (+221XXXXXXXXX)
    phone: payload.phone || payload.preferred_username || null,
  };
}

/**
 * Middleware d'authentification Bearer JWT.
 *
 * Deux stratégies selon l'algorithme du token :
 *  - HS256  → token de développement local (JWT_SECRET)
 *  - RS256  → token Keycloak, vérifié via JWKS
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token manquant ou invalide' });
  }

  const token = authHeader.slice(7);
  const decoded = jwt.decode(token, { complete: true });

  if (!decoded?.header) {
    return res.status(401).json({ error: 'Token malformé' });
  }

  // Token de dev (HS256) — uniquement en développement
  if (decoded.header.alg === 'HS256') {
    if (process.env.NODE_ENV !== 'development') {
      return res.status(401).json({ error: 'Tokens HS256 non autorisés en production' });
    }
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      req.user = extractUser(payload);
      return next();
    } catch (err) {
      return res.status(401).json({ error: 'Token de développement invalide ou expiré' });
    }
  }

  // Token Keycloak (RS256) — vérification JWKS
  jwt.verify(token, getSigningKey, { algorithms: ['RS256'] }, (err, payload) => {
    if (err) {
      logger.debug(`Auth Keycloak échouée : ${err.message}`);
      return res.status(401).json({ error: 'Token invalide ou expiré' });
    }
    req.user = extractUser(payload);
    next();
  });
}

/**
 * Vérifie que l'utilisateur a le rôle admin (FEED_ADMIN).
 * Doit être placé APRÈS authenticate.
 */
function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Accès réservé aux administrateurs (FEED_ADMIN)' });
  }
  next();
}

module.exports = { authenticate, requireAdmin };

