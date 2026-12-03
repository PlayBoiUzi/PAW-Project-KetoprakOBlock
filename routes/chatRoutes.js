const express = require('express');
const ChatController = require('../controllers/chatController');
const validateChatInput = require('../middlewares/validateChatInput');
const { createRateLimiter } = require('../middlewares/rateLimiter');

const router = express.Router();

const chatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  prefix: 'chat',
  message: 'Terlalu banyak pesan ke asisten AI. Tunggu sebentar sebelum bertanya lagi.',
});

router.post('/', chatLimiter, validateChatInput, ChatController.kirim);

module.exports = router;