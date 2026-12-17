require('dotenv').config();
const path = require('path');

module.exports = {
  app: { name: 'Ketoprak O-block',
    tagline: 'Ketoprak langganan anak kos, sekarang pesan tanpa antre.',
    version: 'v1.0',
    author: 'M Dzaky Rafi Al Aziz',
    nim: '20240140185', },
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'ketoprak-oblock-dev-secret-ganti-di-env',
  logFile: path.join(__dirname, '..', 'logs', 'logger.md'),
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  },
  telegram: {
    get botToken() {
      return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    },
    get chatId() {
      return (process.env.TELEGRAM_CHAT_ID || '').trim();
    },
    get pollingEnabled() {
      return process.env.TELEGRAM_POLLING !== 'false';
    },
  },
};

