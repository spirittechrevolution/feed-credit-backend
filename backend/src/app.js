require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const errorHandler = require('./middleware/errorHandler');
const { authenticate } = require('./middleware/auth');
const { isPublicRoute } = require('./middleware/publicRoutes');
const routes = require('./routes');

const app = express();

// Sécurité (désactiver contentSecurityPolicy pour Swagger UI)
app.use(helmet({ contentSecurityPolicy: false }));

// CORS whitelist pour Expo Go, localhost, etc.
const allowedOrigins = [
  'http://localhost:8081',
  'http://localhost:19006',
  'http://192.168.1.18:8081', // ← à adapter selon l'IP de Metro sur votre réseau
  // Ajoutez ici d'autres domaines/tunnels si besoin
];
app.use(cors({
  origin: function (origin, callback) {
    // Autoriser les requêtes sans origin (ex: curl, Postman)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'), false);
  },
  credentials: true,
}));

// Parsing
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Logging HTTP (dev uniquement)
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Documentation Swagger
app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'FeedCredit API',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    filter: true,
    tryItOutEnabled: true,
  },
  customCss: 'body { overflow-y: auto !important; } .swagger-ui { overflow-y: auto !important; }',
}));
app.get('/docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Routes API — garde global : authentification requise sauf whitelist
app.use('/api', (req, res, next) => {
  if (isPublicRoute(req)) return next();
  return authenticate(req, res, next);
}, routes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Gestion des erreurs (doit être en dernier)
app.use(errorHandler);

module.exports = app;
