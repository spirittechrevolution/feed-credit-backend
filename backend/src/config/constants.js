module.exports = {
  // Modes de paiement
  PAYMENT_MODES: {
    CASH: 'CASH',
    FULL_END_MONTH: 'FULL_END_MONTH',
    WEEKLY: 'WEEKLY',
    CUSTOM: 'CUSTOM',
  },

  // Statuts souscription
  SUBSCRIPTION_STATUS: {
    PENDING: 'pending',
    APPROVED: 'approved',
    ACTIVE: 'active',
    COMPLETED: 'completed',
    LATE: 'late',
    REJECTED: 'rejected',
  },

  // Statuts paiement
  PAYMENT_STATUS: {
    PENDING: 'pending',
    COMPLETED: 'completed',
    FAILED: 'failed',
  },

  // Méthodes de paiement
  PAYMENT_METHODS: {
    WAVE: 'wave',
    ORANGE: 'orange',
    MANUAL: 'manual',
  },

  // Statuts offre
  OFFER_STATUS: {
    DRAFT: 'draft',
    ACTIVE: 'active',
    CLOSED: 'closed',
  },

  // Score confiance
  TRUST_SCORE: {
    INITIAL: 0,
    ON_TIME_PAYMENT: +5,
    LATE_PAYMENT: -10,
    BLOCK_PENALTY: -20,
    BLOCK_THRESHOLD: -30,
    ACOMPTE_FULL: 0,       // score > 50
    ACOMPTE_MEDIUM: 30,    // score 20-50
    ACOMPTE_LOW: 50,       // score < 20
  },

  // Rôles
  ROLES: {
    ADMIN: 'admin',
    USER: 'user',
  },
};
