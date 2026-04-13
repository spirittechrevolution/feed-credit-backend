// Script de seed pour insérer les offres initiales dans la base
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Offer, sequelize } = require('../src/models');

const offers = [
  {
    id: '8b86501d-ff08-49bb-a09f-7b6d1efae8ca',
    product_name: 'Boeuf 10kg',
    price_cash: 50000,
    price_credit: 55000,
    current_clients: 8,
    max_clients: 10,
    payment_mode: 'FULL_END_MONTH',
    emoji: '🥩',
    description: 'Boeuf frais de qualité supérieure, idéal pour les repas familiaux. Viande locale sélectionnée avec soin. Livraison sous 24h.',
    deposit: 0,
    category: 'Viande',
    status: 'active',
  },
  {
    id: 'fec4ebcd-3c05-44d4-b4aa-e6012a2e1480',
    product_name: 'Poisson 20kg',
    price_cash: 80000,
    price_credit: 88000,
    current_clients: 5,
    max_clients: 15,
    payment_mode: 'WEEKLY',
    emoji: '🐟',
    description: 'Thiof et capitaine frais pêchés localement. Idéal pour thiéboudienne et autres plats traditionnels. Conditionnement sous vide.',
    deposit: 5000,
    category: 'Poisson',
    status: 'active',
  },
  {
    id: '284cd6a8-4c73-4825-baa5-5b3e4c904766',
    product_name: 'Mouton 25kg',
    price_cash: 125000,
    price_credit: 137500,
    current_clients: 3,
    max_clients: 8,
    payment_mode: 'FULL_END_MONTH',
    emoji: '🐑',
    description: 'Mouton sain et bien nourri. Parfait pour les grandes occasions et fêtes familiales. Abattage halal certifié.',
    deposit: 10000,
    category: 'Mouton',
    status: 'active',
  },
  {
    id: '356770b1-a81d-47f9-8709-829bc9b4f48a',
    product_name: 'Poulet 15kg',
    price_cash: 35000,
    price_credit: 38500,
    current_clients: 10,
    max_clients: 20,
    payment_mode: 'WEEKLY',
    emoji: '🍗',
    description: 'Poulets fermiers élevés naturellement. Chair tendre et savoureuse. Conditionnement hygiénique garanti.',
    deposit: 0,
    category: 'Volaille',
    status: 'active',
  },
];

async function seed() {
  try {
    await sequelize.authenticate();
    for (const offer of offers) {
      await Offer.upsert(offer);
    }
    console.log('✅ Offres insérées avec succès');
    process.exit(0);
  } catch (err) {
    console.error('❌ Erreur seed offres:', err);
    process.exit(1);
  }
}

seed();
