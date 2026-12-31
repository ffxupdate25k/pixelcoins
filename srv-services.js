const cfg = require('./srv-config');
const { q, tx, settings, publicSettings } = require('./srv-db');
const tg = require('./srv-telegram');
const ptx = require('./srv-payments');
const price = require('./srv-price');
const { HttpError } = require('./srv-errors');
const CYCLE = 4 * 3600e3, perDay = (gh) => gh * 0.003, GRAM_PER_TASK_USER = 0.003;
const fail = (m, s = 400) => { throw new HttpError(s, m); };

async function registerUser(u, ref) {
  const [r] = await q(`INSERT INTO users(id,name,username,referred_by) VALUES($1,$2,$3,$4)
    ON CONFLICT(id) DO UPDATE SET name=$2, username=$3, last_seen=now() RETURNING *`,
    [u.id, u.first_name || 'Miner', u.username || null, ref && ref !== u.id ? ref : null]);
  return r;
}
async function checkGate(id) {
  const channels = [];
  for (const c of await q('SELECT chat FROM channels ORDER BY id')) {
    let joined = false;
    try { joined = ['creator', 'administrator', 'member'].includes((await tg.getChatMember(c.chat, id)).status); }
    catch (e) { console.error('Gate', c.chat, e.message); }
    channels.push({ chat: c.chat, joined });
  }
  return { passed: channels.every((c) => c.joined), channels };
}
async function me(id) {
  const [u] = await q('SELECT * FROM users WHERE id=$1', [id]);
  const [f] = await q('SELECT COUNT(*) n FROM users WHERE referred_by=$1 AND ref_rewarded', [id]);
  const s = await publicSettings();
  return { id, name: u.name, notBalance: u.not_balance || 0, hasReferral: !!u.referred_by, friends: Number(f.n), earned: Number(f.n) * Number(s.ref_reward_not || 100), referralReward: Number(s.ref_reward_not || 100),
    bot: cfg.state.bot.username, settings: s };
}
// One immediate NOTCOIN reward per successfully registered referral.
async function referralCheck(run, id) {
  const s = await settings();
  const [r] = await run(`UPDATE users SET ref_rewarded=true WHERE id=$1 AND NOT ref_rewarded AND referred_by IS NOT NULL RETURNING referred_by`, [id]);
  if (r) {
    const reward = Number(s.ref_reward_not || 100);
    await run('UPDATE users SET not_balance=not_balance+$2 WHERE id=$1', [r.referred_by, reward]);
    notify(r.referred_by, `👥 New referral! +${reward} NOTCOIN has been added to your wallet.`);
  }
}
const button = { reply_markup: { inline_keyboard: [[{ text: 'Open Mini App', web_app: { url: cfg.PUBLIC_URL } }]] } };
const notify = (id, text) => tg.sendMessage(id, text, button).catch((e) => console.error('Notify', id, e.message));
const referral = (id) => tx((run) => referralCheck(run, id));
async function applyReferralCode(userId, rawCode) {
  const code = String(rawCode || '').trim().replace(/^NOT/i, '');
  if (!/^\d{1,15}$/.test(code)) fail('Enter a valid referral code.');
  const referrer = Number(code);
  if (!Number.isSafeInteger(referrer) || referrer === Number(userId)) fail('You cannot use your own referral code.');
  return tx(async (run) => {
    const [owner] = await run('SELECT id FROM users WHERE id=$1', [referrer]);
    if (!owner) fail('That referral code was not found.');
    const [updated] = await run('UPDATE users SET referred_by=$2 WHERE id=$1 AND referred_by IS NULL RETURNING id', [userId, referrer]);
    if (!updated) fail('A referral code has already been applied to this account.');
    await referralCheck(run, userId);
    return { ok: true };
  });
}
async function welcome(id, onlyOnce) {
  const [u] = await q(`UPDATE users SET welcomed=true WHERE id=$1 ${onlyOnce ? 'AND NOT welcomed' : ''} RETURNING id`, [id]);
  if (!u) return;
  const s = await settings();
  await tg.sendMessage(id, String(s.welcome_message || 'Welcome to NOTCOIN Rewards! Invite friends, watch ads and earn NOTCOIN.'), { parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: 'Open NOTCOIN Rewards', web_app: { url: cfg.PUBLIC_URL } }]] } })
    .catch(async (e) => { await q('UPDATE users SET welcomed=false WHERE id=$1', [id]); throw e; });
}
// Tells every user about a new task. Links are removed from the text so only the app button leads out.
async function announce(title, description, reward) {
  const clean = (t) => String(t || '').replace(/(https?:\/\/|www\.|t\.me\/|@)\S+/gi, '').trim().slice(0, 300);
  const text = ['🆕 New task added!', '', clean(title), clean(description), Number(reward) > 0 ? `Reward: ${Number(reward).toFixed(6)} NOTCOIN` : ''].filter((x, i) => i < 2 || x).join('\n');
  for (const u of await q('SELECT id FROM users WHERE NOT banned')) {
    await tg.sendMessage(u.id, text, { reply_markup: { inline_keyboard: [[{ text: 'Open Mini App', web_app: { url: cfg.PUBLIC_URL } }]] } }).catch(() => {});
    await new Promise((ok) => setTimeout(ok, 80));
  }
}
const claim = (id) => tx(async (run) => {
  const [u] = await run(`UPDATE users SET energy=energy+gh*0.003/6, last_claim=now() WHERE id=$1 AND last_claim<=now()-interval '4 hours' RETURNING id`, [id]);
  if (!u) fail('Not ready yet.');
});
async function bonus(id) {
  const [u] = await q('UPDATE users SET bonus_wait=now() WHERE id=$1 AND bonus_day IS DISTINCT FROM CURRENT_DATE RETURNING id', [id]);
  if (!u) fail('Come back tomorrow.');
}
const PACKS = [{ gh: 100, cost: 100 }, { gh: 500, cost: 450 }, { gh: 2000, cost: 1600 }];
async function buy(id, i) {
  const p = PACKS[i] || fail('Unknown pack.');
  const [u] = await q('UPDATE users SET energy=energy-$2, gh=gh+$3 WHERE id=$1 AND energy>=$2 RETURNING id', [id, p.cost, p.gh]);
  if (!u) fail('Not enough ENERGY.');
}
const tasks = (id) => q(`SELECT t.id,t.title,t.url,t.description,t.task_type,t.countdown_seconds,t.reward_not,t.max_clicks,t.clicks, d.user_id IS NOT NULL done FROM tasks t LEFT JOIN task_done d ON d.task_id=t.id AND d.user_id=$1
  WHERE t.active AND d.user_id IS NULL AND NOT EXISTS (SELECT 1 FROM task_submissions s WHERE s.task_id=t.id AND s.user_id=$1) AND (t.max_clicks IS NULL OR t.clicks<t.max_clicks) ORDER BY t.id DESC`, [id]);
const doTask = async (id, taskId) => { let title; await tx(async (run) => {
  const [t] = await run('SELECT * FROM tasks WHERE id=$1 AND active AND (max_clicks IS NULL OR clicks<max_clicks) FOR UPDATE', [taskId]);
  if (!t) fail('Task is closed.');
  const [d] = await run('INSERT INTO task_done VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [id, t.id]);
  if (!d) fail('Already done.');
  title = t.title;
  await run('UPDATE tasks SET clicks=clicks+1 WHERE id=$1', [t.id]);
  const taskReward = Number(t.reward_not) > 0 ? Number(t.reward_not) : Number((await settings()).task_reward_not || 5);
  await run('UPDATE users SET not_balance=not_balance+$2 WHERE id=$1', [id, taskReward]);
  await referralCheck(run, id);
}); notify(id, `✅ Task verified: ${title}. Your reward has been added.`); };
const AD_MIN_SECONDS = 5;
// Adds one completed view. Returns false if nothing was added (daily limit, ad off, user banned).
async function credit(run, userId, key) {
  const s = await settings();
  const [a] = await run('SELECT 1 FROM ads WHERE key=$1 AND active', [key]);
  const [u] = await run('SELECT 1 FROM users WHERE id=$1 AND NOT banned', [userId]);
  if (!a || !u) return false;
  const [v] = await run(`INSERT INTO ad_views(user_id,key,day) SELECT $1::bigint,$2::text,CURRENT_DATE WHERE $3::int>0
    ON CONFLICT(user_id,key,day) DO UPDATE SET n=ad_views.n+1 WHERE ad_views.n<$3::int RETURNING n`, [userId, key, Math.trunc(s.ad_limit)]);
  if (!v) return false;
  await run('UPDATE users SET not_balance=not_balance+$2 WHERE id=$1', [userId, Number(s.ad_reward_not || 5)]);
  return true;
}
// Each ad shown gets one session, and a session pays once: from the app or from the network callback, whichever is first.
const startAd = (userId, key) => tx(async (run) => {
  await run('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [userId]);
  await run(`DELETE FROM ad_sessions WHERE user_id=$1 AND ((key=$2 AND NOT done) OR at<now()-interval '1 day')`, [userId, key]);
  const [x] = await run('INSERT INTO ad_sessions(user_id,key) SELECT $1::bigint,$2::text FROM ads WHERE key=$2::text AND active RETURNING id', [userId, key]);
  if (!x) fail('This ad is not available.');
  return { id: Number(x.id) };
});
const cancelAd = async (userId, id) => { await q('DELETE FROM ad_sessions WHERE id=$1 AND user_id=$2 AND NOT done', [id, userId]); };
const finishAd = (userId, id) => tx(async (run) => {
  const s = await settings();
  if (Number(s.ad_trust_app) === 1) {
    const [x] = await run(`UPDATE ad_sessions SET done=true WHERE id=$1 AND user_id=$2 AND NOT done
      AND at<=now()-make_interval(secs=>$3) AND at>now()-interval '15 minutes' RETURNING key`, [id, userId, AD_MIN_SECONDS]);
    if (x) return { counted: await credit(run, userId, x.key) };
  }
  // Already paid by the network callback, or still waiting for it.
  const [y] = await run('SELECT done FROM ad_sessions WHERE id=$1 AND user_id=$2', [id, userId]);
  return { counted: !!y?.done, waiting: !y?.done && Number(s.ad_trust_app) !== 1 };
});
// Network callback (/ads/callback/..).
const adReward = (userId, key) => tx(async (run) => {
  const [x] = await run(`UPDATE ad_sessions SET done=true WHERE id=(SELECT id FROM ad_sessions WHERE user_id=$1 AND key=$2 AND NOT done
    AND at>now()-interval '15 minutes' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING key`, [userId, key]);
  if (x) await credit(run, userId, key);
});
const openOrder = async (id) => (await q(`SELECT * FROM orders WHERE user_id=$1 AND status='waiting' AND expires_at>now() AND address IS NOT NULL ORDER BY id DESC LIMIT 1`, [id]))[0] || null;
async function createOrder(id, payload, legacyClicks) {
  const input = typeof payload === 'string' ? { url: payload, users: legacyClicks, title: 'Community task', type: 'autoverify' } : (payload || {});
  const url = String(input.url || '').trim(), clicks = Math.trunc(Number(input.users || input.clicks));
  if (!/^https:\/\/\S{4,500}$/.test(url)) fail('Enter a valid https:// task link.');
  if (!input.title || String(input.title).trim().length < 3) fail('Enter a task name.');
  // Only Telegram channels and groups can be membership-checked; everything else is timed.
  const taskType = input.type !== 'countdown' && /^https:\/\/(t|telegram)\.me\/[A-Za-z0-9_]{4,32}\/?$/i.test(url) ? 'autoverify' : 'countdown';
  const s = await settings();
  if (clicks < Number(s.task_min_users || 50) || clicks > 100000) fail(`Minimum order is ${s.task_min_users || 50} users.`);
  const amount = Math.round(clicks * GRAM_PER_TASK_USER * 1e4) / 1e4;
  const r = await price.rate(); if (!r) fail('Live NOTCOIN rate is unavailable. Try again shortly.', 503);
  // The live house rate is USD per NOTCOIN; task budget is USD 0.003 per user.
  // This rate is only for task rewards and never affects ENERGY conversion.
  const rewardPerUser = Number((GRAM_PER_TASK_USER / r.price).toFixed(8));
  const o = await tx(async (run) => {
    await run('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [id]);
    const [open] = await run(`SELECT 1 FROM orders WHERE user_id=$1 AND status='waiting' AND expires_at>now()`, [id]);
    if (open) fail('Finish your waiting payment first.');
    return (await run('INSERT INTO orders(user_id,url,clicks,amount,task_title,task_description,task_type,task_reward_not,task_countdown_seconds) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *', [id, url, clicks, amount, String(input.title).trim(), String(input.description || '').trim().slice(0,1000), taskType, rewardPerUser, 15]))[0];
  });
  try {
    const d = await ptx.createDeposit(amount, 'ORDER-' + o.id);
    await q('UPDATE orders SET deposit_id=$2, address=$3, memo=$4 WHERE id=$1', [o.id, d.id, d.address, d.memo]);
  } catch (e) {
    console.error('Deposit:', e.message);
    await q(`UPDATE orders SET status='failed' WHERE id=$1`, [o.id]);
    fail('Could not create the address. Try again.', 502);
  }
  const order = await openOrder(id);
  if (order) notify(id, `🧾 Payment request\n\nSend exactly ${Number(order.amount).toFixed(3)} GRAM (TON network) to:\n${order.address}${order.memo ? '\nMemo: ' + order.memo : ''}`);
  return order;
}
async function checkOrder(o) {
  const d = await ptx.depositStatus(o.deposit_id);
  const st = String(d.status || 'waiting').toLowerCase();
  if (st !== 'paid') return st === 'confirming' || st === 'paying' ? 'detected' : 'waiting';
  let paid;
  await tx(async (run) => {
    const [p] = await run(`UPDATE orders SET status='paid' WHERE id=$1 AND status='waiting' RETURNING *`, [o.id]);
    if (p) await run('INSERT INTO tasks(title,url,gh,max_clicks,description,task_type,reward_not,countdown_seconds) VALUES($1,$2,0,$3,$4,$5,$6,$7)', [p.task_title || ('Task #' + p.id), p.url, p.clicks, p.task_description || '', p.task_type || 'autoverify', Number(p.task_reward_not || 0), Number(p.task_countdown_seconds || 0)]);
    paid = p;
  });
  if (paid) notify(paid.user_id, '✅ Payment confirmed. Your task is now live!');
  if (paid) announce(paid.task_title, paid.task_description, paid.task_reward_not).catch((e) => console.error('Announce:', e.message));
  return 'completed';
}
// Runs every minute so payments are found even when the user has closed the app.
async function sweepOrders() {
  for (const o of await q(`SELECT * FROM orders WHERE status='waiting' AND deposit_id IS NOT NULL AND expires_at>now()-interval '1 day'`))
    await checkOrder(o).catch((e) => console.error('Order', o.id, e.message));
}
async function convertEnergy(id, amount) {
  const r = await price.rate(); if (!r) fail('ENERGY conversion rate is unavailable. Try again shortly.', 503);
  amount = Math.floor(Number(amount) * 100) / 100;
  if (!(amount > 0)) fail('Enter an ENERGY amount.');
  // Independent admin-configurable conversion: default 100 ENERGY = 30 NOTCOIN.
  const receive = Number((amount * (Number(r.notPerEnergy) || 0.30)).toFixed(8));
  const [u] = await q('UPDATE users SET energy=energy-$2, not_balance=not_balance+$3 WHERE id=$1 AND energy>=$2 AND NOT banned RETURNING id', [id, amount, receive]);
  if (!u) fail('Not enough ENERGY.');
  return { converted: amount, received: receive, rate: r };
}
async function withdraw(id, amount, wallet) {
  const s = await settings();
  if (Number(s.withdrawals_open) !== 1) fail('Withdrawals are currently closed. Please check again later.', 403);
  amount = Math.floor(Number(amount) * 1e4) / 1e4;
  if (!(amount >= s.min_withdraw && amount <= s.max_withdraw)) fail(`Enter ${s.min_withdraw} to ${s.max_withdraw} NOT.`);
  if (!/^(UQ|EQ)[\w-]{46}$/.test(wallet || '')) fail('Enter a valid UQ or EQ address.');
  const w = await tx(async (run) => {
    await run('SELECT pg_advisory_xact_lock(7)'); // one at a time, so the daily limit holds
    const [t] = await run(`SELECT COALESCE(SUM(amount),0) n FROM withdrawals WHERE status<>'rejected' AND created_at>now()-interval '1 day'`);
    if (t.n + amount > s.daily_limit) fail('Daily payout limit reached. Try tomorrow.');
    const [u] = await run('UPDATE users SET not_balance=not_balance-$2 WHERE id=$1 AND not_balance>=$2 AND NOT banned RETURNING id', [id, amount]);
    if (!u) fail('Not enough NOTCOIN. Convert ENERGY first.');
    const net = Math.floor(amount * (1 - s.fee) * 1e4) / 1e4;
    return (await run('INSERT INTO withdrawals(user_id,amount,energy,wallet,fee,net) VALUES($1,$2,0,$3,$4,$5) RETURNING id', [id, amount, wallet, Number((amount - net).toFixed(8)), net]))[0];
  });
  const [user] = await q('SELECT name,username FROM users WHERE id=$1',[id]);
  const template = String(s.payout_message || 'Withdrawal received: {amount} NOTCOIN');
  const message = template.replaceAll('{user_id}',String(id)).replaceAll('{amount}',Number(amount).toFixed(6)).replaceAll('{wallet}',wallet).replaceAll('{status}','Queued').replaceAll('{username}',user?.username || user?.name || 'User');
  if (s.payout_channel) tg.sendMessage(s.payout_channel,message,{parse_mode:'HTML'}).catch(e=>console.error('Payout channel notice:',e.message));
  tg.sendMessage(id,message,{parse_mode:'HTML',...button}).catch(e=>console.error('User payout notice:',e.message));
  if (s.payouts_enabled === 1 && s.ptx_key) send(w.id).catch((e) => console.error('Payout', e.message));
}
async function send(wid) {
  const [w] = await q(`UPDATE withdrawals SET status='sending', updated_at=now() WHERE id=$1 AND status='queued' RETURNING *`, [wid]);
  if (!w) return { status: 'skipped' };
  let status = 'review', note = null, hash = null;
  try {
    const s = await settings();
    const net = w.net ?? Math.floor(w.amount * (1 - s.fee) * 1e4) / 1e4;
    const res = await ptx.pay(w.wallet, net, 'NOTCOIN Rewards #' + w.id);
    hash = res.tx_hash || res.hash || res.transaction_hash || res.txHash || res.transaction_id || null;
    const paid = res.success === true || res.ok === true || /^(completed|success|successful|sent|paid)$/i.test(String(res.status || '')) || !!hash;
    if (paid) status = 'paid';
    else note = 'Unclear reply, check the wallet: ' + JSON.stringify(res).slice(0, 300);
  } catch (e) {
    // A clear "no" from PTExchange and a timeout both go to review: never refund or resend automatically.
    note = (e.rejected ? 'PTExchange refused: ' : 'No clear answer, check the wallet: ') + String(e.message).slice(0, 250);
    console.error('Payout', w.id, note);
  }
  await q('UPDATE withdrawals SET status=$2, note=$3, tx_hash=$4, updated_at=now() WHERE id=$1', [w.id, status, note, hash && String(hash)]);
  if (status === 'paid') notify(w.user_id, `✅ Your withdrawal of ${w.amount} ${(await settings()).payout_symbol} has been paid.`);
  return { status, note };
}
const resolve = (wid, paid) => tx(async (run) => {
  const [w] = await run(`UPDATE withdrawals SET status=$2, updated_at=now() WHERE id=$1 AND status IN('queued','review') RETURNING *`, [wid, paid ? 'paid' : 'rejected']);
  if (!w) fail('Already handled.');
  if (!paid) await run('UPDATE users SET not_balance=not_balance+$2 WHERE id=$1', [w.user_id, w.amount]);
  notify(w.user_id, paid ? `✅ Your withdrawal of ${w.amount} NOTCOIN has been paid.` : `❌ Your withdrawal of ${w.amount} NOTCOIN was rejected and refunded.`);
});
const recoverPayouts = () => q(`UPDATE withdrawals SET status='review', note='Server restarted while sending' WHERE status='sending'`);
module.exports = { notify, referral, applyReferralCode, welcome, announce, PACKS, convertEnergy, registerUser, checkGate, me, claim, bonus, buy, tasks, doTask, adReward, startAd, finishAd, cancelAd, openOrder, createOrder, checkOrder, sweepOrders, withdraw, send, resolve, recoverPayouts };
