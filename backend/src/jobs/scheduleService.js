const cron = require('node-cron');
const logger = require('../utils/logger');

const scheduleService = {
  start() {
    // Rappels paiement : tous les jours à 8h
    cron.schedule('0 8 * * *', () => {
      logger.info('[CRON] Exécution rappels paiement');
      // require('../jobs/paymentReminders').run();
    });

    // Mise à jour scores confiance : tous les lundis à 6h
    cron.schedule('0 6 * * 1', () => {
      logger.info('[CRON] Mise à jour scores confiance');
      // require('../jobs/updateTrustScore').run();
    });

    // Clôture offres expirées : tous les jours à minuit
    cron.schedule('0 0 * * *', () => {
      logger.info('[CRON] Clôture offres expirées');
      // require('../jobs/closeExpiredOffers').run();
    });

    logger.info('Tâches planifiées démarrées');
  },
};

module.exports = scheduleService;
