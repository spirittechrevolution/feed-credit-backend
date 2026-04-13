const WebSocket = require('ws');
const redis = require('../config/redis');
const logger = require('../utils/logger');

class PushService {
  constructor() {
    this.wss = null;
    this.clients = new Map(); // userId -> Set<WebSocket>
  }

  initialize(server) {
    this.wss = new WebSocket.Server({ server, path: '/push' });

    this.wss.on('connection', (ws, req) => {
      const userId = this._getUserIdFromRequest(req);
      if (!userId) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      if (!this.clients.has(userId)) {
        this.clients.set(userId, new Set());
      }
      this.clients.get(userId).add(ws);
      logger.info(`WebSocket connecté : userId=${userId}`);

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data);
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          }
        } catch (_) { /* ignorer les messages malformés */ }
      });

      ws.on('close', () => {
        this.clients.get(userId)?.delete(ws);
        if (this.clients.get(userId)?.size === 0) {
          this.clients.delete(userId);
        }
      });
    });

    // Écouter les messages Redis pour le broadcast cross-instance
    // Chaque client ioredis gère sa propre file de retry — ne PAS partager le retryStrategy
    const subscriber = new (require('ioredis'))({
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT) || 6379,
      retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
      lazyConnect: false,
    });
    subscriber.on('error', (err) => logger.warn(`Redis subscriber : ${err.message}`));
    // Appel unique — ioredis gère automatiquement la re-souscription sur reconnexion
    subscriber.subscribe('push_notifications').catch((err) =>
      logger.warn(`Redis subscribe échoué : ${err.message}`)
    );
    subscriber.on('message', (_channel, message) => {
      try {
        const { userId, notification } = JSON.parse(message);
        this.sendToUser(userId, notification);
      } catch (e) {
        logger.warn(`Push message invalide : ${e.message}`);
      }
    });

    logger.info('Service WebSocket initialisé sur /push');
  }

  async sendToUser(userId, notification) {
    const connections = this.clients.get(String(userId));
    if (connections && connections.size > 0) {
      const payload = JSON.stringify({ type: 'notification', data: notification, timestamp: Date.now() });
      connections.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(payload);
        }
      });
      return true;
    }
    // Delivery différé : stocker en Redis
    await redis.lpush(`pending_notifications:${userId}`, JSON.stringify(notification));
    return false;
  }

  _getUserIdFromRequest(req) {
    // Le userId est passé en query param ?userId= (à sécuriser avec JWT en phase 2)
    const url = new URL(req.url, `http://${req.headers.host}`);
    return url.searchParams.get('userId') || null;
  }
}

module.exports = new PushService();
