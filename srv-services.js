const cfg = require('./srv-config');
const { q, tx, settings, publicSettings } = require('./srv-db');
const tg = require('./srv-telegram');
const ptx = require('./srv-payments');
const price = require('./srv-price');
const { HttpError } = require('./srv-errors');
const CYCLE = 4 * 3600e3, perDay = (gh) => gh * 0.003;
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
  const [f] = await q('SELECT COUNT(*) n FROM users WHERE referred_by=$1 AND ref_mined', [id]);
  return { id, name: u.name, energy: u.energy, notcoin: u.notcoin, gh: u.gh, perDay: perDay(u.gh), friends: f.n,
    nextClaim: +u.last_claim + CYCLE, cycle: CYCLE, bonusUsed: !!u.bonus_day && u.bonus_day.toDateString() === new Date().toDateString(),
    bot: cfg.state.bot.username, rate: await price.rate(), settings: await publicSettings() };
}
// Referral pays in two halves: first claim, then two completed tasks.
async function referralCheck(run, id) {
  const s = await settings();
  for (const [flag, cond] of [['ref_mined', 'true'], ['ref_tasked', 'ref_mined AND (SELECT COUNT(*) FROM task_done WHERE user_id=$1)>=2']]) {
    const [r] = await run(`UPDATE users SET ${flag}=true WHERE id=$1 AND NOT ${flag} AND referred_by IS NOT NULL AND ${cond} RETURNING referred_by`, [id]);
    if (r) await run('UPDATE users SET gh=gh+$2 WHERE id=$1', [r.referred_by, s.ref_half]);
  }
}
const claim = (id) => tx(async (run) => {
  const [u] = await run(`UPDATE users SET energy=energy+gh*0.003/6, last_claim=now() WHERE id=$1 AND last_claim<=now()-interval '4 hours' RETURNING id`, [id]);
  if (!u) fail('Not ready yet.');
  await referralCheck(run, id);
});
async function bonus(id) {
  const s = await settings();
  const [u] = await q('UPDATE users SET energy=energy+$2, bonus_day=CURRENT_DATE WHERE id=$1 AND bonus_day IS DISTINCT FROM CURRENT_DATE RETURNING id', [id, s.daily_bonus]);
  if (!u) fail('Come back tomorrow.');
}
const PACKS = [{ gh: 100, cost: 100 }, { gh: 500, cost: 450 }, { gh: 2000, cost: 1600 }];
async function buy(id, i) {
  const p = PACKS[i] || fail('Unknown pack.');
  const [u] = await q('UPDATE users SET energy=energy-$2, gh=gh+$3 WHERE id=$1 AND energy>=$2 RETURNING id', [id, p.cost, p.gh]);
  if (!u) fail('Not enough ENERGY.');
}
async function tasks(id) {
  const [zero] = await q('SELECT COUNT(*) n FROM tasks WHERE active AND reward_not_per_user<=0');
  if (zero && zero.n > 0) {
    const [s, r] = await Promise.all([settings(), price.rate()]);
    if (r && r.notPerGram > 0) {
      const perUser = Math.round(s.click_price * r.notPerGram * 1e8) / 1e8;
      await q('UPDATE tasks SET reward_not_per_user=$1, reward_pool=$1*COALESCE(max_clicks,0) WHERE active AND reward_not_per_user<=0', [perUser]);
    }
  }
  return q(`SELECT t.id,t.title,t.url,t.gh,t.reward_not_per_user,t.reward_pool,t.max_clicks,t.clicks, d.user_id IS NOT NULL done FROM tasks t LEFT JOIN task_done d ON d.task_id=t.id AND d.user_id=$1
    WHERE t.active AND (t.max_clicks IS NULL OR t.clicks<t.max_clicks OR d.user_id IS NOT NULL) ORDER BY t.id DESC`, [id]);
}
const doTask = (id, taskId) => tx(async (run) => {
  const [t] = await run('SELECT * FROM tasks WHERE id=$1 AND active AND (max_clicks IS NULL OR clicks<max_clicks) FOR UPDATE', [taskId]);
  if (!t) fail('Task is closed.');
  const [d] = await run('INSERT INTO task_done VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1', [id, t.id]);
  if (!d) fail('Already done.');
  await run('UPDATE tasks SET clicks=clicks+1 WHERE id=$1', [t.id]);
  await run('UPDATE users SET notcoin=notcoin+$2 WHERE id=$1', [id, t.reward_not_per_user]);
  await referralCheck(run, id);
});
function adReward(userId, key) {
  return tx(async (run) => {
    const s = await settings();
    const [a] = await run('SELECT 1 FROM ads WHERE key=$1 AND active', [key]);
    const [u] = await run('SELECT 1 FROM users WHERE id=$1 AND NOT banned', [userId]);
    if (!a || !u) return;
    const [v] = await run(`INSERT INTO ad_views(user_id,key,day) VALUES($1,$2,CURRENT_DATE)
      ON CONFLICT(user_id,key,day) DO UPDATE SET n=ad_views.n+1 WHERE ad_views.n<$3 RETURNING n`, [userId, key, s.ad_limit]);
    if (v) await run('UPDATE users SET gh=gh+$2 WHERE id=$1', [userId, s.ad_gh]);
  });
}
const openOrder = async (id) => (await q(`SELECT * FROM orders WHERE user_id=$1 AND status='waiting' AND expires_at>now() AND address IS NOT NULL ORDER BY id DESC LIMIT 1`, [id]))[0] || null;
async function createOrder(id, url, clicks, title) {
  if (!/^https:\/\/\S{4,200}$/.test(url || '')) fail('Enter a link starting with https://');
  if (![50, 100, 250, 500, 1000].includes(clicks)) fail('Choose a user amount (minimum 50).');
  const s = await settings(), r = await price.rate();
  if (!r || !(r.notPerGram > 0)) fail('The live NOTCOIN rate is unavailable. Try again soon.', 503);
  const amount = Math.round(clicks * s.click_price * 1e4) / 1e4;
  const rewardPerUser = Math.round(s.click_price * r.notPerGram * 1e8) / 1e8;
  const rewardPool = Math.round(rewardPerUser * clicks * 1e8) / 1e8;
  const o = await tx(async (run) => {
    await run('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [id]);
    const [open] = await run(`SELECT 1 FROM orders WHERE user_id=$1 AND status='waiting' AND expires_at>now()`, [id]);
    if (open) fail('Finish your waiting payment first.');
    return (await run('INSERT INTO orders(user_id,title,url,clicks,amount,reward_not_per_user,reward_pool) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [id, String(title || 'Community task').slice(0,80), url, clicks, amount, rewardPerUser, rewardPool]))[0];
  });
  try {
    const d = await ptx.createDeposit(amount, 'ORDER-' + o.id);
    await q('UPDATE orders SET deposit_id=$2, address=$3 WHERE id=$1', [o.id, d.id, d.address]);
  } catch (e) {
    console.error('Deposit:', e.message);
    await q(`UPDATE orders SET status='failed' WHERE id=$1`, [o.id]);
    fail('Could not create the address. Try again.', 502);
  }
  return openOrder(id);
}
async function checkOrder(o) {
  const d = await ptx.depositStatus(o.deposit_id);
  if (d.status !== 'completed' || !(Number(d.amount_received) >= o.amount)) return d.status === 'completed' ? 'waiting' : d.status || 'waiting';
  await tx(async (run) => {
    const [p] = await run(`UPDATE orders SET status='paid' WHERE id=$1 AND status='waiting' RETURNING *`, [o.id]);
    if (p) await run('INSERT INTO tasks(title,url,gh,reward_not_per_user,reward_pool,max_clicks) VALUES($1,$2,0,$3,$4,$5)', [p.title, p.url, p.reward_not_per_user, p.reward_pool, p.clicks]);
  });
  return 'completed';
}
// Runs every minute so payments are found even when the user has closed the app.
async function sweepOrders() {
  for (const o of await q(`SELECT * FROM orders WHERE status='waiting' AND deposit_id IS NOT NULL AND expires_at>now()-interval '1 day'`))
    await checkOrder(o).catch((e) => console.error('Order', o.id, e.message));
}
async function convertEnergy(id, energyAmount) {
  const r = await price.rate();
  if (!r || !(r.perNot > 0)) fail('The live NOTCOIN rate is unavailable. Try again soon.', 503);
  const energy = Math.floor(Number(energyAmount) * 1e4) / 1e4;
  if (!(energy > 0)) fail('Enter a valid ENERGY amount.');
  const not = Math.floor((energy / r.perNot) * 1e8) / 1e8;
  if (!(not > 0)) fail('Amount is too small to convert.');
  const [u] = await q('UPDATE users SET energy=energy-$2, notcoin=notcoin+$3 WHERE id=$1 AND energy>=$2 AND NOT banned RETURNING id', [id, energy, not]);
  if (!u) fail('Not enough ENERGY.');
  return { energy, notcoin: not, rate: r.perNot };
}
async function withdraw(id, amount, wallet) {
  const s = await settings();
  amount = Math.floor(Number(amount) * 1e8) / 1e8;
  if (!(amount >= s.min_withdraw && amount <= s.max_withdraw)) fail(`Enter ${s.min_withdraw} to ${s.max_withdraw} NOT.`);
  if (!/^(UQ|EQ)[\w-]{46}$/.test(wallet || '')) fail('Enter a valid UQ or EQ address.');
  const w = await tx(async (run) => {
    await run('SELECT pg_advisory_xact_lock(7)');
    const [t] = await run(`SELECT COALESCE(SUM(amount),0) n FROM withdrawals WHERE status<>'rejected' AND created_at>now()-interval '1 day'`);
    if (t.n + amount > s.daily_limit) fail('Daily payout limit reached. Try tomorrow.');
    const [u] = await run('UPDATE users SET notcoin=notcoin-$2 WHERE id=$1 AND notcoin>=$2 AND NOT banned RETURNING id', [id, amount]);
    if (!u) fail('Not enough NOTCOIN. Convert ENERGY first.');
    return (await run('INSERT INTO withdrawals(user_id,amount,energy,notcoin_debited,wallet) VALUES($1,$2,0,$2,$3) RETURNING id', [id, amount, wallet]))[0];
  });
  if (s.payouts_enabled === 1 && s.ptx_key) send(w.id).catch((e) => console.error('Payout', e.message));
}
async function send(wid) {
  const [w] = await q(`UPDATE withdrawals SET status='sending' WHERE id=$1 AND status='queued' RETURNING *`, [wid]);
  if (!w) return;
  const s = await settings();
  try {
    const res = await ptx.pay(w.wallet, Math.floor(w.amount * (1 - s.fee) * 1e4) / 1e4, 'Pixel Coins #' + w.id);
    const ok = res.success === true || res.ok === true || res.status === 'completed';
    await q('UPDATE withdrawals SET status=$2, note=$3 WHERE id=$1', [w.id, ok ? 'paid' : 'review', ok ? null : 'Unclear reply, check the wallet']);
  } catch (e) {
    // Never refund or resend automatically: the money may already have left.
    await q(`UPDATE withdrawals SET status='review', note=$2 WHERE id=$1`, [w.id, e.message.slice(0, 200)]);
  }
}
const resolve = (wid, paid) => tx(async (run) => {
  const [w] = await run(`UPDATE withdrawals SET status=$2 WHERE id=$1 AND status IN('queued','review') RETURNING *`, [wid, paid ? 'paid' : 'rejected']);
  if (!w) fail('Already handled.');
  if (!paid) { if (w.notcoin_debited > 0) await run('UPDATE users SET notcoin=notcoin+$2 WHERE id=$1', [w.user_id, w.notcoin_debited]); else await run('UPDATE users SET energy=energy+$2 WHERE id=$1', [w.user_id, w.energy]); }
});
const recoverPayouts = () => q(`UPDATE withdrawals SET status='review', note='Server restarted while sending' WHERE status='sending'`);
module.exports = { PACKS, registerUser, checkGate, me, claim, bonus, buy, tasks, doTask, adReward, openOrder, createOrder, convertEnergy, checkOrder, sweepOrders, withdraw, send, resolve, recoverPayouts };
