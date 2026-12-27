const express = require('express');
const cfg = require('./srv-config');
const svc = require('./srv-services');
const tg = require('./srv-telegram');
const { settings } = require('./srv-db');
const router = express.Router();
router.post('/webhook', express.json(), (req, res) => {
  if (req.get('X-Telegram-Bot-Api-Secret-Token') !== cfg.WEBHOOK_SECRET) return res.sendStatus(403);
  res.sendStatus(200);
  const m = req.body.message;
  if (!m || !m.from || m.from.is_bot || m.chat.type !== 'private') return;
  const start = /^\/start(?:@[\w]+)?(?:\s+([^\s]+))?/i.exec(String(m.text || ''));
  if (!start) return;
  const ref = /^ref_(\d{1,15})$/.exec(start[1] || '');
  Promise.all([svc.registerUser(m.from, ref ? Number(ref[1]) : null), settings()])
    .then(([, s]) => tg.sendMessage(m.chat.id, String(s.start_message || '⛏ Welcome to Pixel Coins!'), {
      reply_markup: { inline_keyboard: [[{ text: 'Open Pixel Coins', web_app: { url: cfg.PUBLIC_URL } }]] }
    }))
    .catch((e) => console.error('Webhook:', e.message));
});
module.exports = router;
