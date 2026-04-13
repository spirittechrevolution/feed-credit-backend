/**
 * publicRoutes.js
 * Liste blanche des routes accessibles sans authentification.
 * Toutes les autres routes /api/* nécessitent un Bearer token valide.
 *
 * Format : { method: 'POST'|'GET'|..., path: string | RegExp }
 */

const PUBLIC_ROUTES = [
  // ── Inscription (3 étapes) ──────────────────────────────────
  { method: 'POST', path: '/api/auth/register/send-otp' },
  { method: 'POST', path: '/api/auth/register/verify-otp' },
  { method: 'POST', path: '/api/auth/register' },

  // ── Connexion / Session ─────────────────────────────────────
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/refresh' },
  { method: 'POST', path: '/api/auth/logout' },

  // ── Mot de passe oublié ─────────────────────────────────────
  { method: 'POST', path: '/api/auth/forgot-password' },
  { method: 'POST', path: '/api/auth/reset-password' },

  // ── Dev utils ───────────────────────────────────────────────
  { method: 'POST', path: '/api/auth/token-dev' },
  { method: 'GET',  path: '/api/auth/keycloak-info' },

  // ── Offres publiques (lecture) ──────────────────────────────
  { method: 'GET', path: /^\/api\/offers(\/[^/]+)?$/ },

  // ── Santé ───────────────────────────────────────────────────
  { method: 'GET', path: '/health' },
];

/**
 * Vérifie si la requête correspond à une route publique.
 */
function isPublicRoute(req) {
  const method = req.method.toUpperCase();
  const path = req.baseUrl + req.path; // chemin complet, indépendant du point de montage

  return PUBLIC_ROUTES.some((route) => {
    if (route.method !== method) return false;
    if (route.path instanceof RegExp) return route.path.test(path);
    return route.path === path;
  });
}

module.exports = { isPublicRoute, PUBLIC_ROUTES };
