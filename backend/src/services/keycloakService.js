/**
 * keycloakService.js
 * Interactions avec l'API Keycloak (token endpoint + Admin REST API).
 * Realm : feed_credit — Username = numéro de téléphone (+221XXXXXXXXX)
 */

const axios = require('axios');
const logger = require('../utils/logger');

const BASE_URL = () => process.env.KEYCLOAK_URL;
const REALM = () => process.env.KEYCLOAK_REALM;
const TOKEN_ENDPOINT = () => `${BASE_URL()}/realms/${REALM()}/protocol/openid-connect/token`;
const ADMIN_BASE = () => `${BASE_URL()}/admin/realms/${REALM()}`;

// ---------- Helpers ----------

/**
 * Obtenir un token Admin via client_credentials.
 * Utilisé pour toutes les opérations Admin REST API.
 */
async function getAdminToken() {
  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: process.env.KEYCLOAK_CLIENT_ID,
    client_secret: process.env.KEYCLOAK_CLIENT_SECRET,
  });

  const { data } = await axios.post(TOKEN_ENDPOINT(), params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 10000,
  });
  return data.access_token;
}

function adminHeaders(adminToken) {
  return { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };
}

// ---------- Auth flows ----------

/**
 * Login password : échange phone + password contre des tokens Keycloak.
 * @returns {{ access_token, refresh_token, expires_in, token_type }}
 */
async function login(phone, password) {
  const params = new URLSearchParams({
    grant_type: 'password',
    client_id: process.env.KEYCLOAK_CLIENT_ID,
    client_secret: process.env.KEYCLOAK_CLIENT_SECRET,
    username: phone,         // Le username Keycloak = numéro de téléphone
    password,
    scope: 'openid profile',
  });

  const { data } = await axios.post(TOKEN_ENDPOINT(), params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 10000,
  });
  return data;
}

/**
 * Renouveler un access_token via un refresh_token.
 */
async function refreshToken(refreshToken) {
  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: process.env.KEYCLOAK_CLIENT_ID,
    client_secret: process.env.KEYCLOAK_CLIENT_SECRET,
    refresh_token: refreshToken,
  });

  const { data } = await axios.post(TOKEN_ENDPOINT(), params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 10000,
  });
  return data;
}

/**
 * Invalider un refresh_token (logout).
 */
async function logout(refreshToken) {
  const params = new URLSearchParams({
    client_id: process.env.KEYCLOAK_CLIENT_ID,
    client_secret: process.env.KEYCLOAK_CLIENT_SECRET,
    refresh_token: refreshToken,
  });

  await axios.post(
    `${BASE_URL()}/realms/${REALM()}/protocol/openid-connect/logout`,
    params.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 10000 }
  );
}

// ---------- Admin REST API ----------

/**
 * Cherche un user Keycloak par son numéro de téléphone (= username).
 * @returns {object|null}
 */
async function findUserByPhone(phone) {
  const adminToken = await getAdminToken();
  const { data } = await axios.get(`${ADMIN_BASE()}/users`, {
    headers: adminHeaders(adminToken),
    params: { username: phone, exact: true },
    timeout: 10000,
  });
  return data.length > 0 ? data[0] : null;
}

/**
 * Créer un user Keycloak avec username = phone.
 * NB : le rôle doit être assigné séparément via assignRole().
 */
async function createUser(phone, password, { email } = {}) {
  const adminToken = await getAdminToken();

  const body = {
    username: phone,
    enabled: true,
    attributes: { phone: [phone] },
    credentials: [{ type: 'password', value: password, temporary: false }],
  };
  if (email) {
    body.email = email;
    body.emailVerified = false;
  }
  // Ajout firstName/lastName si fournis
  if (arguments[2]?.firstName) body.firstName = arguments[2].firstName;
  if (arguments[2]?.lastName) body.lastName = arguments[2].lastName;

  // Créer le user
  const createRes = await axios.post(`${ADMIN_BASE()}/users`, body,
    { headers: adminHeaders(adminToken), timeout: 10000 });

  // Récupérer l'ID depuis le header Location
  const location = createRes.headers['location'] || '';
  const userId = location.split('/').pop();
  if (!userId) throw new Error('Impossible de récupérer l\'ID du user créé');

  return { userId, adminToken };
}

/**
 * Réinitialiser le mot de passe d'un user via l'Admin API.
 */
async function resetPassword(keycloakUserId, newPassword) {
  const adminToken = await getAdminToken();
  await axios.put(
    `${ADMIN_BASE()}/users/${keycloakUserId}/reset-password`,
    { type: 'password', value: newPassword, temporary: false },
    { headers: adminHeaders(adminToken), timeout: 10000 }
  );
}

/**
 * Met à jour les informations d'un user dans Keycloak.
 * @param {string} keycloakUserId
 * @param {{ email?, firstName?, lastName?, phone?, enabled? }} updates
 */
async function updateUser(keycloakUserId, updates = {}) {
  const adminToken = await getAdminToken();

  const body = {};
  if (typeof updates.enabled === 'boolean') body.enabled = updates.enabled;
  if (updates.email !== undefined) {
    body.email = updates.email || null;
    body.emailVerified = false;
  }
  if (updates.firstName !== undefined) body.firstName = updates.firstName;
  if (updates.lastName !== undefined) body.lastName = updates.lastName;
  // NOTE: phone = username dans ce realm (editUsernameAllowed: false)
  // Le numéro de téléphone ne peut pas être modifié via cette fonction.

  await axios.put(
    `${ADMIN_BASE()}/users/${keycloakUserId}`,
    body,
    { headers: adminHeaders(adminToken), timeout: 10000 }
  );
}

/**
 * Supprime un user dans Keycloak.
 * @param {string} keycloakUserId
 */
async function deleteUser(keycloakUserId) {
  const adminToken = await getAdminToken();
  await axios.delete(
    `${ADMIN_BASE()}/users/${keycloakUserId}`,
    { headers: adminHeaders(adminToken), timeout: 10000 }
  );
}

/**
 * Assigne un rôle realm à un user.
 */
async function assignRole(keycloakUserId, roleName, adminToken) {
  const token = adminToken || await getAdminToken();
  // Récupérer la définition du rôle
  const { data: role } = await axios.get(
    `${ADMIN_BASE()}/roles/${roleName}`,
    { headers: adminHeaders(token), timeout: 10000 }
  );
  // Affecter le rôle
  await axios.post(
    `${ADMIN_BASE()}/users/${keycloakUserId}/role-mappings/realm`,
    [role],
    { headers: adminHeaders(token), timeout: 10000 }
  );
}

/**
 * Récupère les rôles Keycloak d'un utilisateur par son ID Keycloak.
 * Retourne un tableau de noms de rôles (ex: ['FEED_CLIENT']).
 */
async function getUserRoles(keycloakUserId) {
  const adminToken = await getAdminToken();
  const { data } = await axios.get(
    `${ADMIN_BASE()}/users/${keycloakUserId}/role-mappings/realm`,
    { headers: adminHeaders(adminToken), timeout: 10000 }
  );
  return data.map(r => r.name);
}

module.exports = { login, refreshToken, logout, findUserByPhone, createUser, resetPassword, updateUser, deleteUser, assignRole, getUserRoles };
