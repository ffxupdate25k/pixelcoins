const crypto = require('crypto');
const e = process.env, BOT_TOKEN = e.BOT_TOKEN || '';
module.exports = {
  BOT_TOKEN,
  PUBLIC_URL: (e.PUBLIC_URL || e.RENDER_EXTERNAL_URL || '').replace(/\/+$/, ''),
  ADMIN_IDS: (e.ADMIN_IDS || '').split(',').map(Number).filter((n) => n > 0),
  WEBHOOK_SECRET: crypto.createHash('sha256').update('webhook:' + BOT_TOKEN).digest('hex').slice(0, 48),
  PORT: Number(e.PORT) || 3000,
  state: { bot: { username: null } }
};
