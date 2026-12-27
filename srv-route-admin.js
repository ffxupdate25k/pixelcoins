const router = require('express').Router();
const { q, settings, TEXT_KEYS } = require('./srv-db');
const { PUBLIC_URL } = require('./srv-config');
const svc = require('./srv-services');
const tg = require('./srv-telegram');
const { HttpError, wrap } = require('./srv-errors');
const { requireAuth, requireAdmin } = require('./srv-auth');
router.use(requireAuth, requireAdmin);
const send = (fn) => wrap(async (req, res) => res.json((await fn(req)) ?? { ok: true }));
const bad = (m) => { throw new HttpError(400, m); };
router.get('/overview', send(async () => (await q(`SELECT
 (SELECT COUNT(*) FROM users) "Users", (SELECT COUNT(*) FROM users WHERE created_at>now()-interval '1 day') "New 24h",
 (SELECT COUNT(*) FROM users WHERE last_seen>now()-interval '1 day') "Active 24h", (SELECT COUNT(*) FROM users WHERE ref_mined) "Referrals",
 (SELECT COUNT(*) FROM tasks WHERE active) "Tasks", (SELECT COUNT(*) FROM withdrawals WHERE status IN('queued','review')) "To check",
 (SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='paid') "Paid NOT"`))[0]));
router.get('/users', send((r) => q(`SELECT id,name,username,energy,gh,banned FROM users WHERE $1='' OR id::text=$1 OR username ILIKE $1 ORDER BY created_at DESC LIMIT 20`, [String(r.query.q || '')])));
router.post('/users/:id', send(async (r) => {
  const e = Number(r.body.energy) || 0, g = Math.trunc(Number(r.body.gh) || 0);
  await q('UPDATE users SET energy=GREATEST(0,energy+$2), gh=GREATEST(0,gh+$3), banned=COALESCE($4,banned) WHERE id=$1', [r.params.id, e, g, typeof r.body.banned === 'boolean' ? r.body.banned : null]);
}));
router.get('/tasks', send(() => q('SELECT * FROM tasks ORDER BY id DESC LIMIT 50')));
router.post('/tasks', send(async (r) => {
  if (!r.body.title || !/^https:\/\//.test(r.body.url)) bad('Add a name and an https link.');
  await q('INSERT INTO tasks(title,url,gh,reward_not_per_user,max_clicks) VALUES($1,$2,0,$3,$4)', [r.body.title, r.body.url, Math.max(0, Number(r.body.reward_not_per_user) || 0), Math.max(50, Math.trunc(Number(r.body.max_clicks) || 50))]);
}));
router.delete('/tasks/:id', send(async (r) => { await q('UPDATE tasks SET active=false WHERE id=$1', [r.params.id]); }));
router.get('/orders', send(() => q('SELECT id,user_id,clicks,amount,status FROM orders ORDER BY id DESC LIMIT 30')));
router.get('/payouts', send(() => q(`SELECT * FROM withdrawals WHERE status IN('queued','sending','review') ORDER BY id LIMIT 30`)));
router.post('/payouts/:id', send(async (r) => { await svc.resolve(Number(r.params.id), r.body.paid === true); }));
router.get('/channels', send(() => q('SELECT * FROM channels ORDER BY id')));
router.post('/channels', send(async (r) => {
  const chat = tg.normalizeChat(r.body.chat) || bad('Enter @channelname.');
  await q('INSERT INTO channels(chat) VALUES($1) ON CONFLICT DO NOTHING', [String(chat)]);
}));
router.delete('/channels/:id', send(async (r) => { await q('DELETE FROM channels WHERE id=$1', [r.params.id]); }));
router.get('/ads', send(() => q('SELECT * FROM ads ORDER BY id')));
router.post('/ads', send(async (r) => {
  const { name, script, placement } = r.body;
  const key = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '') || bad('Add a name.');
  if (script && !/^https:\/\//.test(script)) bad('Script link must start with https://');
  await q('INSERT INTO ads(key,name,script,placement) VALUES($1,$2,$3,$4) ON CONFLICT(key) DO UPDATE SET script=$3, placement=$4, active=true', [key, name, script || null, placement || null]);
}));
router.delete('/ads/:id', send(async (r) => { await q('UPDATE ads SET active=false WHERE id=$1', [r.params.id]); }));
router.get('/settings', send(async () => {
  const { ad_secret, ptx_key, ...s } = await settings();
  return { ...s, ptx_key: '', ptx_key_saved: !!ptx_key };
}));
router.post('/settings', send(async (r) => {
  for (const k of Object.keys(await settings())) {
    const raw = String(r.body[k] ?? '').trim();
    if (!raw || k === 'ad_secret') continue; // an empty box keeps the saved value
    const v = Number(raw);
    if (!TEXT_KEYS.includes(k) && !(v >= 0 && (k !== 'fee' || v < 1))) bad('Check the value of ' + k);
    await q('UPDATE settings SET value=$2 WHERE key=$1', [k, raw]);
  }
}));
router.get('/callbacks', send(async () => {
  const base = `${PUBLIC_URL}/ads/callback/`, key = `?secret=${(await settings()).ad_secret}`;
  return { Adsgram: `${base}adsgram${key}&uid=[userId]`, Monetag: `${base}monetag${key}&uid={ymid}&event={reward_event_type}` };
}));
router.post('/broadcast', send(async (r) => {
  const text = String(r.body.text || '').slice(0, 3500) || bad('Write a message.');
  const users = await q('SELECT id FROM users WHERE NOT banned');
  (async () => { for (const u of users) { await tg.sendMessage(u.id, text).catch(() => {}); await new Promise((ok) => setTimeout(ok, 60)); } })();
  return { sending: users.length };
}));
module.exports = router;
