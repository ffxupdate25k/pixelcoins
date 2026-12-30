require('dotenv').config();
const path = require('path');
const express = require('express');
const cfg = require('./srv-config');
const { init, settings } = require('./srv-db');
const svc = require('./srv-services');
const tg = require('./srv-telegram');
const { HttpError } = require('./srv-errors');
if (!cfg.BOT_TOKEN || !process.env.DATABASE_URL) { console.error('Set BOT_TOKEN and DATABASE_URL.'); process.exit(1); }
const app = express();
app.get('/healthz', (req, res) => res.send('ok'));
app.use('/telegram', require('./srv-route-webhook'));
// Ad networks call this after a completed view: /ads/callback/monetag?secret=..&uid=..
app.get('/ads/callback/:key', async (req, res, next) => {
  const s = await settings().catch(() => null);
  if (!s || !s.ad_secret || req.query.secret !== s.ad_secret) return res.sendStatus(403);
  const uid = Number(req.query.uid);
  if (!Number.isSafeInteger(uid) || (req.query.event && req.query.event !== 'valued')) return res.send('ignored');
  svc.adReward(uid, req.params.key).then(() => res.send('ok'), next);
});
app.use('/api/admin', express.json({limit:"2mb"}), require('./srv-route-admin'));
app.use('/api', express.json({limit:"2mb"}), require('./srv-route-user'));
app.get('/splash', async (req, res) => res.json({ image: (await settings().catch(() => ({}))).splash_image || '' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'web-index.html')));
// Only web-* files are ever served.
app.get(/^\/(web-[a-z-]+\.(?:js|css))$/, (req, res) => res.sendFile(path.join(__dirname, req.params[0])));
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ ...err.extra, error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
(async () => {
  // Database schema must be ready before serving API requests. Network calls to
  // Telegram and payout recovery are non-essential for serving the dashboard,
  // so run them after the HTTP server is already accepting requests.
  await init();
  app.listen(cfg.PORT, () => console.log('Running on port ' + cfg.PORT));

  setInterval(() => svc.sweepOrders().catch((e) => console.error('Order sweep:', e.message)), 60000);

  // Background startup: do not make users wait for external services.
  svc.recoverPayouts().catch((e) => console.error('Payout recovery:', e.message));
  tg.getMe().then((me) => { cfg.state.bot.username = me.username; })
    .catch((e) => console.error('Telegram bot info:', e.message));

  if (cfg.PUBLIC_URL) {
    tg.setWebhook(cfg.PUBLIC_URL + '/telegram/webhook', cfg.WEBHOOK_SECRET)
      .catch((e) => console.error('Webhook setup:', e.message));
    tg.setChatMenuButton('Open', cfg.PUBLIC_URL)
      .catch((e) => console.error('Telegram menu setup:', e.message));
  }
})().catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
