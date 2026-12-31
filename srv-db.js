const { Pool, types } = require('pg');
const crypto = require('crypto');
types.setTypeParser(1700, parseFloat);
types.setTypeParser(20, Number);
const url = process.env.DATABASE_URL || '';
const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
pool.on('error', (e) => console.error('Postgres:', e.message));
const q = async (sql, p) => (await pool.query(sql, p)).rows;
async function tx(fn) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const r = await fn(async (s, p) => (await c.query(s, p)).rows); await c.query('COMMIT'); return r; }
  catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS not_rate_history(id BIGSERIAL PRIMARY KEY, price NUMERIC(20,12) NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS not_rate_history_recorded_idx ON not_rate_history(recorded_at DESC);
CREATE TABLE IF NOT EXISTS users(id BIGINT PRIMARY KEY, name TEXT, username TEXT, energy NUMERIC(20,4) NOT NULL DEFAULT 0 CHECK(energy>=0),
 gh INT NOT NULL DEFAULT 100, not_balance NUMERIC(20,8) NOT NULL DEFAULT 0, referred_by BIGINT, ref_mined BOOLEAN NOT NULL DEFAULT false, ref_tasked BOOLEAN NOT NULL DEFAULT false, ref_rewarded BOOLEAN NOT NULL DEFAULT false,
 last_claim TIMESTAMPTZ NOT NULL DEFAULT now(), bonus_day DATE, banned BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS channels(id SERIAL PRIMARY KEY, chat TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS tasks(id SERIAL PRIMARY KEY, title TEXT NOT NULL, url TEXT NOT NULL, gh INT NOT NULL DEFAULT 1, max_clicks INT, clicks INT NOT NULL DEFAULT 0, active BOOLEAN NOT NULL DEFAULT true, description TEXT NOT NULL DEFAULT '', task_type TEXT NOT NULL DEFAULT 'autoverify', countdown_seconds INT NOT NULL DEFAULT 0, reward_not NUMERIC(20,8) NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS task_done(user_id BIGINT, task_id INT, PRIMARY KEY(user_id,task_id));
CREATE TABLE IF NOT EXISTS orders(id SERIAL PRIMARY KEY, user_id BIGINT NOT NULL, url TEXT NOT NULL, clicks INT NOT NULL, amount NUMERIC(20,4) NOT NULL, task_title TEXT, task_description TEXT, task_type TEXT, task_reward_not NUMERIC(20,8), task_countdown_seconds INT NOT NULL DEFAULT 0,
 deposit_id TEXT, address TEXT, status TEXT NOT NULL DEFAULT 'waiting', expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '1 hour');
CREATE TABLE IF NOT EXISTS withdrawals(id SERIAL PRIMARY KEY, user_id BIGINT NOT NULL, amount NUMERIC(20,4) NOT NULL, energy NUMERIC(20,4) NOT NULL,
 wallet TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ads(id SERIAL PRIMARY KEY, key TEXT UNIQUE NOT NULL, name TEXT NOT NULL, script TEXT, placement TEXT, active BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS ad_views(user_id BIGINT, key TEXT, day DATE, n INT NOT NULL DEFAULT 1, PRIMARY KEY(user_id,key,day));
CREATE TABLE IF NOT EXISTS task_submissions(id BIGSERIAL PRIMARY KEY, task_id INT NOT NULL REFERENCES tasks(id), user_id BIGINT NOT NULL, screenshot_data TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(task_id,user_id));
`;
const DEFAULTS = { welcome_message: 'Welcome to NOTCOIN Rewards! Invite friends, watch ads and earn NOTCOIN.', task_min_users: 50, click_price: 0.003, daily_bonus: 1000, min_withdraw: 25, fee: 0.005, ref_half: 2500, ad_gh: 5, ref_reward_not: 100, ad_reward_not: 5, task_reward_not: 5, ad_limit: 10, ad_trust_app: 1,
  payouts_enabled: 0, dashboard_popup_enabled: 0, payout_symbol: 'NOT', max_withdraw: 100, daily_limit: 1000, not_price_min: 0.000210, not_price_max: 0.000292, not_price_current: 0.000251, energy_to_not_rate: 0.30, withdrawals_open: 1, dashboard_popup_message: '', developer_link: '', premium_emoji_ids: '', payout_channel: '', payout_message: '🎉 NOTCOIN WITHDRAWAL RECEIVED\n\n👤 User: {user_id}\n💎 Amount: {amount} NOTCOIN\n📬 Status: {status}', ptx_key: '', oxapay_key: '', splash_image: '' };
const TEXT_KEYS = ['splash_image', 'oxapay_key', 'payout_symbol', 'ptx_key', 'ad_secret', 'welcome_message', 'dashboard_popup_message', 'developer_link', 'premium_emoji_ids', 'payout_channel', 'payout_message'];
async function init() {
  await pool.query(SCHEMA);
  await pool.query('ALTER TABLE settings ALTER COLUMN value TYPE TEXT');
  await pool.query("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS task_type TEXT NOT NULL DEFAULT 'autoverify', ADD COLUMN IF NOT EXISTS countdown_seconds INT NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS reward_not NUMERIC(20,8) NOT NULL DEFAULT 0");
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS not_balance NUMERIC(20,8) NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS ref_rewarded BOOLEAN NOT NULL DEFAULT false');
  await pool.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS task_title TEXT, ADD COLUMN IF NOT EXISTS task_description TEXT, ADD COLUMN IF NOT EXISTS task_type TEXT, ADD COLUMN IF NOT EXISTS task_reward_not NUMERIC(20,8), ADD COLUMN IF NOT EXISTS task_countdown_seconds INT NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS bonus_wait TIMESTAMPTZ');
  await pool.query('ALTER TABLE orders ADD COLUMN IF NOT EXISTS memo TEXT');
  await pool.query('CREATE TABLE IF NOT EXISTS ad_sessions(id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL, key TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), done BOOLEAN NOT NULL DEFAULT false)');
  await pool.query('ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS fee NUMERIC(20,8), ADD COLUMN IF NOT EXISTS net NUMERIC(20,8), ADD COLUMN IF NOT EXISTS tx_hash TEXT, ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ');
  await pool.query('ALTER TABLE tasks ADD COLUMN IF NOT EXISTS removed BOOLEAN');
  await pool.query('UPDATE tasks SET removed = NOT active WHERE removed IS NULL');
  await pool.query('ALTER TABLE tasks ALTER COLUMN removed SET DEFAULT false');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS welcomed BOOLEAN NOT NULL DEFAULT true');
  await pool.query('ALTER TABLE users ALTER COLUMN welcomed SET DEFAULT false');
  await pool.query('CREATE TABLE IF NOT EXISTS task_starts(user_id BIGINT, task_id INT, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(user_id,task_id))');
  await pool.query("UPDATE settings SET value='1000' WHERE key='daily_bonus' AND value='70'");
  await q(`INSERT INTO settings VALUES('ad_secret',$1) ON CONFLICT DO NOTHING`, [crypto.randomBytes(24).toString('hex')]);
  await q("UPDATE settings SET value='0.000292' WHERE key='not_price_max' AND value='0.000294'");
  for (const [k, v] of Object.entries(DEFAULTS)) await q('INSERT INTO settings VALUES($1,$2) ON CONFLICT DO NOTHING', [k, v]);
  await q(`INSERT INTO not_rate_history(price) SELECT value::numeric FROM settings WHERE key='not_price_current' AND NOT EXISTS (SELECT 1 FROM not_rate_history)`);
  await q(`INSERT INTO ads(key,name) VALUES('monetag','Monetag'),('adsgram','Adsgram') ON CONFLICT DO NOTHING`);
  await q("UPDATE ads SET placement='12587677' WHERE key='monetag' AND placement IS NULL");
  await q("UPDATE ads SET placement='68595' WHERE key='adsgram' AND placement IS NULL");
}
const settings = async () => Object.fromEntries((await q('SELECT * FROM settings')).map((r) => [r.key, TEXT_KEYS.includes(r.key) ? r.value : Number(r.value)]));
// What users may see: never the API key or the ad secret.
const publicSettings = async () => { const { ptx_key, oxapay_key, splash_image, ad_secret, ...safe } = await settings(); return safe; };
module.exports = { q, tx, init, settings, publicSettings, TEXT_KEYS };
