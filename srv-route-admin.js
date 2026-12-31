const router = require('express').Router();
const { q, settings, TEXT_KEYS } = require('./srv-db');
const { PUBLIC_URL } = require('./srv-config');
const svc = require('./srv-services');
const tg = require('./srv-telegram');
const { HttpError, wrap } = require('./srv-errors');
const { requireAuth, requireAdmin } = require('./srv-auth');
const price = require('./srv-price');
router.use(requireAuth, requireAdmin);
const send = (fn) => wrap(async (req, res) => res.json((await fn(req)) ?? { ok: true }));
const bad = (m) => { throw new HttpError(400, m); };
router.get('/overview', send(async () => (await q(`SELECT
 (SELECT COUNT(*) FROM users) "Users", (SELECT COUNT(*) FROM users WHERE created_at>now()-interval '1 day') "New 24h",
 (SELECT COUNT(*) FROM users WHERE last_seen>now()-interval '1 day') "Active 24h", (SELECT COUNT(*) FROM users WHERE ref_mined) "Referrals",
 (SELECT COUNT(*) FROM tasks WHERE active) "Tasks", (SELECT COUNT(*) FROM withdrawals WHERE status IN('queued','review')) "To check",
 (SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='paid') "Paid NOTCOIN"`))[0]));
router.get('/users', send((r) => q(`SELECT id,name,username,energy,gh,not_balance,banned,created_at,last_seen FROM users WHERE $1='' OR id::text=$1 OR username ILIKE $2 OR name ILIKE $2 ORDER BY created_at DESC LIMIT 50`, [String(r.query.q || ''), '%' + String(r.query.q || '') + '%'])));
router.post('/users/:id', send(async (r) => {
  const e = Number(r.body.energy) || 0, g = Math.trunc(Number(r.body.gh) || 0), n = Number(r.body.not_balance) || 0;
  await q('UPDATE users SET energy=GREATEST(0,energy+$2), gh=GREATEST(0,gh+$3), not_balance=GREATEST(0,not_balance+$4), banned=COALESCE($5,banned) WHERE id=$1', [r.params.id, e, g, n, typeof r.body.banned === 'boolean' ? r.body.banned : null]);
}));
router.get('/tasks', send(() => q('SELECT * FROM tasks WHERE NOT removed ORDER BY id DESC LIMIT 50')));
router.post('/tasks', send(async (r) => {
  const link = String(r.body.url || '').trim().replace(/^@/, 'https://t.me/');
  if (!r.body.title || !/^https:\/\//.test(link)) bad('Add a name and an https link.');
  const type = ['autoverify','countdown','screenshot'].includes(r.body.task_type) ? r.body.task_type : 'autoverify';
  const max = Math.max(0, Math.trunc(Number(r.body.max_clicks) || 0));
  const reward = Math.max(0, Number(r.body.reward_not) || Number((await settings()).task_reward_not || 5));
  await q('INSERT INTO tasks(title,url,gh,max_clicks,description,task_type,countdown_seconds,reward_not,active) VALUES($1,$2,0,$3,$4,$5,$6,$7,$8)',
    [String(r.body.title).trim(), link, max || null, String(r.body.description || '').slice(0,1000), type, Math.max(5,Math.min(3600,Number(r.body.countdown_seconds)||30)), reward, r.body.active !== false]);
  if (r.body.active !== false) svc.announce(r.body.title, r.body.description, reward).catch((e) => console.error('Announce:', e.message));
}));
router.post('/tasks/:id', send(async (r) => { await q('UPDATE tasks SET active=true WHERE id=$1', [r.params.id]); }));
router.delete('/tasks/:id', send(async (r) => { await q('UPDATE tasks SET active=false, removed=true WHERE id=$1', [r.params.id]); }));
router.get('/orders', send(() => q('SELECT id,user_id,clicks,amount,status FROM orders ORDER BY id DESC LIMIT 30')));
router.get('/submissions', send(() => q(`SELECT s.id,s.task_id,s.user_id,s.status,s.created_at,s.screenshot_data,t.title FROM task_submissions s JOIN tasks t ON t.id=s.task_id WHERE s.status='pending' ORDER BY s.created_at LIMIT 50`)));
router.post('/submissions/:id', send(async (r) => { const ok=r.body.approved===true; const [s]=await q('UPDATE task_submissions SET status=$2 WHERE id=$1 AND status=\'pending\' RETURNING *',[r.params.id,ok?'approved':'rejected']); if(!s) bad('Submission already reviewed.'); if(ok) { const [t]=await q('SELECT reward_not FROM tasks WHERE id=$1',[s.task_id]); const [d]=await q('INSERT INTO task_done(user_id,task_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING user_id',[s.user_id,s.task_id]); if(d && t) { await q('UPDATE users SET not_balance=not_balance+$2 WHERE id=$1',[s.user_id,Number(t.reward_not)>0?Number(t.reward_not):Number((await settings()).task_reward_not||5)]); await q('UPDATE tasks SET clicks=clicks+1 WHERE id=$1',[s.task_id]); } } if(!ok) await q('DELETE FROM task_submissions WHERE id=$1',[s.id]); svc.notify(s.user_id, ok ? '✅ Your task proof was approved and your reward added.' : '❌ Your task proof was rejected. You can try the task again.'); }));
router.get('/payouts', send(() => q(`SELECT * FROM withdrawals WHERE status IN('queued','sending','review') ORDER BY id LIMIT 30`)));
router.get('/payout-status', send(async () => { const s = await settings(); return { on: s.payouts_enabled === 1, key: !!s.ptx_key, symbol: s.payout_symbol }; }));
router.post('/payouts/:id/send', send(async (r) => {
  const out = await svc.send(Number(r.params.id));
  if (out.status !== 'paid') bad(out.note || 'Only queued withdrawals can be sent.');
}));
router.post('/payouts/:id', send(async (r) => { await svc.resolve(Number(r.params.id), r.body.paid === true); }));
router.get('/channels', send(() => q('SELECT * FROM channels ORDER BY id')));
router.post('/channels', send(async (r) => {
  const chat = tg.normalizeChat(r.body.chat) || bad('Enter @channelname.');
  await q('INSERT INTO channels(chat) VALUES($1) ON CONFLICT DO NOTHING', [String(chat)]);
}));
router.delete('/channels/:id', send(async (r) => { await q('DELETE FROM channels WHERE id=$1', [r.params.id]); }));
router.get('/ads', send(() => q('SELECT * FROM ads ORDER BY id')));
router.post('/ads', send(async (r) => {
  const { name, script } = r.body;
  let placement = String(r.body.placement || '').trim();
  if (/^monetag$/i.test(name)) placement = placement.replace(/^show_/i, '');
  const key = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '') || bad('Add a name.');
  if (script && !/^https:\/\//.test(script)) bad('Script link must start with https://');
  await q('INSERT INTO ads(key,name,script,placement) VALUES($1,$2,$3,$4) ON CONFLICT(key) DO UPDATE SET script=$3, placement=$4, active=true', [key, name, script || null, placement || null]);
}));
router.delete('/ads/:id', send(async (r) => { await q('UPDATE ads SET active=false WHERE id=$1', [r.params.id]); }));
router.get('/settings', send(async () => {
  const { ad_secret, ptx_key, oxapay_key, splash_image, ...s } = await settings();
  return { ...s, ptx_key: '', ptx_key_saved: !!ptx_key, oxapay_key: '', oxapay_key_saved: !!oxapay_key, splash_image: '' };
}));
router.post('/settings', send(async (r) => {
  const before = await settings();
  const min = Number(r.body.not_price_min ?? before.not_price_min);
  const max = Number(r.body.not_price_max ?? before.not_price_max);
  if (!(min > 0 && max >= min)) bad('NOT rate limits are invalid.');
  const requestedRate = r.body.not_price_current == null || String(r.body.not_price_current).trim() === '' ? before.not_price_current : Number(r.body.not_price_current);
  if (!Number.isFinite(requestedRate) || requestedRate < min || requestedRate > max) bad(`NOT rate must be between ${min} and ${max} USD.`);
  for (const k of Object.keys(before)) {
    const raw = String(r.body[k] ?? '').trim();
    if (!raw || k === 'ad_secret') continue; // an empty box keeps the saved value
    const v = Number(raw);
    if (!TEXT_KEYS.includes(k) && !(Number.isFinite(v) && v >= 0 && (k !== 'fee' || v < 1))) bad('Check the value of ' + k);
    if (k === 'not_price_current' && (v < min || v > max)) bad(`NOT rate must be between ${min} and ${max} USD.`);
    await q('UPDATE settings SET value=$2 WHERE key=$1', [k, raw]);
  }
  if (r.body.not_price_current != null && String(r.body.not_price_current).trim() !== '') await price.setRate(requestedRate);
}));
router.get('/callbacks', send(async () => {
  const base = `${PUBLIC_URL}/ads/callback/`, key = `?secret=${(await settings()).ad_secret}`;
  return { Adsgram: `${base}adsgram${key}&uid=[userId]`, Monetag: `${base}monetag${key}&uid={ymid}&event={reward_event_type}` };
}));
router.post('/broadcast', send(async (r) => {
  const text = String(r.body.text || '').slice(0, 1000);
  const legacyText = String(r.body.button_text || '').slice(0, 64), legacyUrl = String(r.body.button_url || '');
  const buttons = Array.isArray(r.body.buttons) ? r.body.buttons.slice(0,5).filter(b => b && String(b.text||'').trim() && String(b.url||'').trim()) : (legacyText ? [{text:legacyText,url:legacyUrl}] : []);
  const photo = String(r.body.photo || '');
  if (!text && !photo) bad('Write a message or choose a photo.');
  if (buttons.some(b => !/^https:\/\//i.test(String(b.url||'')))) bad('Every inline button needs a valid https:// link.');
  let bytes = null;
  if (photo) { const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo); if (!m) bad('Choose a valid image.'); bytes = Buffer.from(m[2], 'base64'); if (bytes.length > 1400000) bad('Image must be under 1.4 MB.'); }
  const users = await q('SELECT id FROM users WHERE NOT banned');
  const markup = buttons.length ? { inline_keyboard: buttons.map(b => [{ text:String(b.text).slice(0,64), url:String(b.url) }]) } : undefined;
  (async () => { for (const u of users) { try { if (bytes) await tg.sendPhoto(u.id, bytes, text, markup ? { reply_markup: markup } : {}); else await tg.sendMessage(u.id, text, markup ? { reply_markup: markup } : {}); } catch (e) {} await new Promise((ok) => setTimeout(ok, 80)); } })();
  return { sending: users.length };
}));
module.exports = router;
