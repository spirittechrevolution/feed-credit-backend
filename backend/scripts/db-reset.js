/**
 * db-reset.js
 * Supprime toutes les tables de l'app et les recrée d'après les modèles Sequelize.
 * UTILISATION : npm run db:reset  (développement uniquement)
 */

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { sequelize } = require('../src/models');

async function reset() {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ db:reset est interdit en production.');
    process.exit(1);
  }

  try {
    await sequelize.authenticate();
    console.log('✅ Connexion PostgreSQL établie');

    console.log('⚠️  Suppression et recréation des tables (force: true)...');
    await sequelize.sync({ force: true });
    console.log('✅ Tables recréées avec les nouveaux schémas');

    console.log('');
    console.log('✅ db:reset terminé. Vous pouvez relancer : npm run dev');
  } catch (err) {
    console.error('❌ Erreur lors du reset :', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

reset();
