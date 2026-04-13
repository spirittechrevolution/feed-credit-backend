const Redis = require('ioredis');
const logger = require('../utils/logger');

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  // En dev, arrêter les reconnexions après 3 tentatives plutôt que de spammer les logs
  retryStrategy: (times) => {
    if (times > 3) {
      logger.warn('Redis inaccessible — fonctionnement sans cache/push temps réel');
      return null; // stoppe les reconnexions
    }
    return Math.min(times * 200, 1000);
  },
});

redis.on('connect', () => logger.info('Connexion Redis établie'));
redis.on('error', (err) => logger.debug(`Redis erreur : ${err.message}`));

module.exports = redis;
