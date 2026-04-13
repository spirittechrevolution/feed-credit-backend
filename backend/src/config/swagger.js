const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'FeedCredit API',
      version: '1.0.0',
      description: 'API de la plateforme de crédit alimentaire FeedCredit — Dakar, Sénégal',
      contact: {
        name: 'Équipe FeedCredit',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Serveur de développement',
      },
      {
        url: 'https://api.feedcredit.sn',
        description: 'Serveur de production',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Token JWT obtenu via Keycloak',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                message: { type: 'string' },
              },
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            phone: { type: 'string', example: '+221781234567' },
            name: { type: 'string', example: 'Moussa Diallo' },
            email: { type: 'string', format: 'email', nullable: true, example: 'moussa@email.com' },
            role: { type: 'string', enum: ['user', 'admin'] },
            trust_score: { type: 'integer', example: 20 },
            credit_limit: { type: 'number', example: 70000 },
            is_blocked: { type: 'boolean' },
          },
        },
        Offer: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            product_name: { type: 'string', example: 'Boeuf entier 50kg' },
            description: { type: 'string' },
            price_cash: { type: 'number', example: 250000 },
            price_credit: { type: 'number', example: 275000 },
            payment_mode: {
              type: 'string',
              enum: ['CASH', 'FULL_END_MONTH', 'WEEKLY', 'CUSTOM'],
            },
            max_clients: { type: 'integer', example: 10 },
            current_clients: { type: 'integer', example: 3 },
            due_date: { type: 'string', format: 'date-time' },
            status: { type: 'string', enum: ['draft', 'active', 'closed'] },
            is_group: { type: 'boolean' },
          },
        },
        Subscription: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            user_id: { type: 'integer' },
            offer_id: { type: 'integer' },
            total_amount: { type: 'number', example: 275000 },
            deposit_amount: { type: 'number', example: 82500 },
            status: {
              type: 'string',
              enum: ['pending', 'approved', 'active', 'completed', 'late', 'rejected'],
            },
            payment_schedule: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  due_date: { type: 'string', format: 'date' },
                  amount: { type: 'number' },
                  paid: { type: 'boolean' },
                },
              },
            },
          },
        },
        Payment: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            subscription_id: { type: 'integer' },
            amount: { type: 'number', example: 275000 },
            method: { type: 'string', enum: ['wave', 'orange', 'manual'] },
            transaction_id: { type: 'string' },
            status: { type: 'string', enum: ['pending', 'completed', 'failed'] },
            paid_at: { type: 'string', format: 'date-time' },
          },
        },
        AuthResponse: {
          type: 'object',
          properties: {
            user: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                phone: { type: 'string', example: '+221771234567' },
                name: { type: 'string', example: 'Fatou Diallo' },
                email: { type: 'string', example: 'fatou@email.com', nullable: true },
                role: { type: 'string', enum: ['user', 'admin'] },
                trust_score: { type: 'integer', example: 0 },
              },
            },
            access_token: { type: 'string', description: 'JWT valide 5 minutes (Keycloak) ou 24h (dev)' },
            refresh_token: { type: 'string', description: 'Token pour renouveler la session' },
            expires_in: { type: 'integer', example: 300 },
            token_type: { type: 'string', example: 'Bearer' },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  // Fichiers contenant les annotations JSDoc
  apis: ['./backend/src/routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
