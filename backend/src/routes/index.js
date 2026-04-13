const express = require('express');
const router = express.Router();

router.use('/auth', require('./authRoutes'));
router.use('/offers', require('./offerRoutes'));
router.use('/subscriptions', require('./subscriptionRoutes'));
router.use('/payments', require('./paymentRoutes'));
router.use('/users', require('./userRoutes'));

module.exports = router;
