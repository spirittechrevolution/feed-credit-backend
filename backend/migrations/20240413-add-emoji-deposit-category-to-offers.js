"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn("Offers", "emoji", {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn("Offers", "deposit", {
      type: Sequelize.FLOAT,
      allowNull: true,
    });
    await queryInterface.addColumn("Offers", "category", {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn("Offers", "emoji");
    await queryInterface.removeColumn("Offers", "deposit");
    await queryInterface.removeColumn("Offers", "category");
  },
};
