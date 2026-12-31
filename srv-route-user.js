const router = require('express').Router();
const { q } = require('./srv-db');
const tg = require('./srv-telegram');
const svc = require('./srv-services');
const price = require('./srv-price');
const { wrap, HttpError } = require('./srv-errors');
const { requireAuth, requireGate } = require('./srv-auth');
router.use(requireAuth);
router.get('/gate', wrap(async (req, res) => res.json(req.isAdmin ? { passed: true, channels: [] } : await svc.checkGate(req.user.id))));
router.post('/welcome', wrap(async (req, res) => { await svc.welcome(req.user.id, true).catch((e) => console.error('Welcome:', e.message)); res.json({ ok: true }); }));
router.use(requireGate);
const send = (fn) => wrap(async (req, res) => res.json((await fn(req)) ?? { ok: true }));
router.get('/me', send(async (r) => (await svc.referral(r.user.id), { ...(await svc.me(r.user.id)), isAdmin: r.isAdmin, packs: svc.PACKS })));
router.post('/referral/apply', send((r) => svc.applyReferralCode(r.user.id, r.body.code)));
router.post('/claim', send((r) => svc.claim(r.user.id)));
router.post('/bonus', send((r) => svc.bonus(r.user.id)));
router.post('/buy', send((r) => svc.buy(r.user.id, r.body.pack)));
router.get('/tasks', send(async (r) => ({ tasks: await svc.tasks(r.user.id), order: await svc.openOrder(r.user.id) })));
router.post('/tasks/:id', send((r) => svc.doTask(r.user.id, Number(r.params.id))));
router.get('/ads/today', send(async (r) => q('SELECT key, n FROM ad_views WHERE user_id=$1 AND day=CURRENT_DATE', [r.user.id])));
router.post('/ads/start', send((r) => svc.startAd(r.user.id, String(r.body.key || ''))));
router.post('/ads/done', send((r) => svc.finishAd(r.user.id, Number(r.body.id) || 0)));
router.post('/ads/cancel', send((r) => svc.cancelAd(r.user.id, Number(r.body.id) || 0)));
router.get('/ads', send(async () => q('SELECT key,name,script,placement FROM ads WHERE active ORDER BY id')));
router.get('/rate', send(async () => ({ rate: await price.rate() })));
router.post('/order', send((r) => svc.createOrder(r.user.id, r.body)));
router.post('/task-submit/:id', send(async (r) => {
  const taskId = Number(r.params.id), [t] = await q('SELECT * FROM tasks WHERE id=$1 AND active', [taskId]);
  if (!t) throw new HttpError(404, 'Task is unavailable.');
  if (t.task_type === 'screenshot') { const data = String(r.body.screenshot || ''); if (!data.startsWith('data:image/')) throw new HttpError(400, 'Upload a screenshot.'); }
  let timed = t.task_type === 'countdown' ? Number(t.countdown_seconds) || 15 : 0;
  if (t.task_type === 'autoverify') {
    const match = /^https?:\/\/(?:t|telegram)\.me\/([A-Za-z0-9_]{4,32})/i.exec(t.url);
    let unable = !match;
    if (match) {
      let member;
      try { member = await tg.getChatMember('@' + match[1], r.user.id); }
      catch (e) { unable = /inaccessible|chat not found|not a member|admin_required|forbidden/i.test(e.message); }
      if (!unable && !['member','administrator','creator'].includes(member?.status)) throw new HttpError(400, 'Join the Telegram channel first, then try again.');
    }
    if (unable) timed = 15;
  }
  if (timed) {
    await q('INSERT INTO task_starts(user_id,task_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [r.user.id, taskId]);
    const [s] = await q('SELECT GREATEST(0, CEIL($3 - EXTRACT(EPOCH FROM now()-at)))::int AS wait FROM task_starts WHERE user_id=$1 AND task_id=$2', [r.user.id, taskId, timed]);
    if (Number(s.wait) > 0) return { status: 'wait', seconds: Number(s.wait) };
  }
  const [d] = await q('INSERT INTO task_submissions(task_id,user_id,screenshot_data,status) VALUES($1,$2,$3,$4) ON CONFLICT(task_id,user_id) DO NOTHING RETURNING id', [taskId, r.user.id, t.task_type === 'screenshot' ? String(r.body.screenshot).slice(0,1800000) : null, t.task_type === 'screenshot' ? 'pending' : 'approved']);
  if (!d) throw new HttpError(409, 'You already submitted this task.');
  if (t.task_type !== 'screenshot') await svc.doTask(r.user.id, taskId);
  if (t.task_type === 'screenshot') svc.notify(r.user.id, `📤 Proof received for: ${t.title}. Waiting for review.`);
  return { ok: true, status: t.task_type === 'screenshot' ? 'pending' : 'approved' };
}));
router.get('/order/:id', send(async (r) => {
  const [o] = await q('SELECT * FROM orders WHERE id=$1 AND user_id=$2', [Number(r.params.id), r.user.id]);
  if (!o) return { status: 'missing' };
  if (o.status === 'paid') return { status: 'completed' };
  return { status: o.deposit_id ? await svc.checkOrder(o) : o.status };
}));
router.get('/withdrawals', send((r) => q('SELECT id,amount,fee,net,status,wallet,tx_hash,created_at,updated_at FROM withdrawals WHERE user_id=$1 ORDER BY id DESC LIMIT 10', [r.user.id])));
router.post('/convert', send((r) => svc.convertEnergy(r.user.id, r.body.amount)));
router.post('/withdraw', send((r) => svc.withdraw(r.user.id, r.body.amount, String(r.body.wallet || '').trim())));
router.get('/chart', send((r) => price.candles(r.query.i)));
module.exports = router;
