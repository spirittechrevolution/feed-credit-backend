const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const http = require('http');
const app = require('./src/app');
const { sequelize } = require('./src/models');
const pushService = require('./src/services/pushService');
const scheduleService = require('./src/jobs/scheduleService');
const logger = require('./src/utils/logger');

const PORT = process.env.PORT || 3000;

const server = http.createServer(app);

// Initialiser le service WebSocket (notifications push)
pushService.initialize(server);

async function start() {
  // Connexion base de données (non bloquante en dev)
  try {
    await sequelize.authenticate();
    logger.info('Connexion PostgreSQL établie');

    if (process.env.NODE_ENV === 'development') {
      try {
        await sequelize.sync({ alter: true });
        logger.info('Modèles synchronisés');
      } catch (syncErr) {
        // Erreur de cast de colonne (ex: INTEGER → UUID) — les tables doivent être recroisées
        if (syncErr.message.includes('cannot be cast') || syncErr.message.includes('uuid')) {
          logger.error(`Erreur de migration de schéma : ${syncErr.message}`);
          logger.error('Les colonnes existantes ne peuvent pas être converties automatiquement.');
          logger.error('Lancez : npm run db:reset  (supprime et recrois les tables)');
          process.exit(1);
        }
        throw syncErr;
      }
    }
  } catch (dbErr) {
    logger.warn(`PostgreSQL indisponible : ${dbErr.message}`);
    logger.warn('Le serveur démarre sans base de données (lancez Docker Compose)');
  }

  // Démarrer les tâches planifiées
  scheduleService.start();

  // Démarrer le serveur HTTP + WebSocket
  server.listen(PORT, () => {
    logger.info(`Serveur démarré sur le port ${PORT}`);
    logger.info(`WebSocket actif sur le port ${PORT} (path: /push)`);
  });
}

start();
