/**
 * smsService.js
 * Envoi de SMS via l'API LAfricaMobile (LAMPUSH).
 * Format des numéros : E.164 international (ex: +2250712345678, +221XXXXXXXXX)
 *
 * Variables d'environnement requises :
 *   LAM_SMS_URL       – ex: https://lamsms.lafricamobile.com/api
 *   LAM_ACCOUNT_ID    – identifiant du compte LAM
 *   LAM_PASSWORD      – mot de passe du compte LAM
 *   LAM_SENDER        – nom expéditeur affiché sur le téléphone du destinataire
 */

const axios = require('axios');
const logger = require('../utils/logger');

/**
 * Envoie un SMS via l'API LAMPUSH.
 * @param {string} to   - Numéro destinataire format E.164 (ex: +221XXXXXXXXX)
 * @param {string} text - Contenu du message
 */
async function sendSms(to, text) {
  // Simulation systématique : ne jamais appeler l'API externe
  logger.info(`[SMS-DEV] → ${to} : ${text}`);
  return { simulated: true };
}

/**
 * Envoie un code OTP par SMS.
 * @param {string} phone - Numéro destinataire
 * @param {string} otp   - Code OTP à 6 chiffres
 */
async function sendOtp(phone, otp) {
  const message =
    `Votre code de vérification FeedCredit est : ${otp}. Ce code expire dans 5 minutes. Ne le partagez pas.`;
  return sendSms(phone, message);
}

module.exports = { sendSms, sendOtp };
