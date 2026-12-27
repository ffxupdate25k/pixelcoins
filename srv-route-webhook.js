const express = require('express');
const cfg = require('./srv-config');
const svc = require('./srv-services');
const tg = require('./srv-telegram');
const router = express.Router();
router.post('/webhook', express.json(), (req, res) => {
  if (req.get('X-Telegram-Bot-Api-Secret-Token') !== cfg.WEBHOOK_SECRET) return res.sendStatus(403);
  res.sendStatus(200);
  const m = req.body.message;
  if (!m || !m.from || m.from.is_bot || m.chat.type !== 'private') return;
  const ref = /^\/start\s+ref_(\d{1,15})/.exec(m.text || '');
  svc.registerUser(m.from, ref ? Number(ref[1]) : null)
    .then(() => tg.sendMessage(m.chat.id, '⛏ Welcome to Pixel Coins!', { reply_markup: { inline_keyboard: [[{ text: 'Open Pixel Coins', web_app: { url: cfg.PUBLIC_URL } }]] } }))
    .catch((e) => console.error('Webhook:', e.message));
});
module.exports = router;
