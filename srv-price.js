// Admin-controlled NOT/USD rate with persistent history; no external price APIs.
const { q, settings } = require('./srv-db');
let lastSnapshotAt = 0;
function round(n, d=12) { return Number(Number(n).toFixed(d)); }
const AUTO_TICK_MS = 15000;
let advancing = null;
async function rate() {
  // This is an internally simulated house rate, not a real exchange quote.
  // A bounded random walk makes it move automatically while respecting admin limits.
  if (!advancing && Date.now() - lastSnapshotAt >= AUTO_TICK_MS) {
    advancing = (async () => {
      const s = await settings();
      const min = Number(s.not_price_min) || 0.000210;
      const max = Number(s.not_price_max) || 0.000292;
      const current = Number(s.not_price_current) || ((min + max) / 2);
      if (!(min > 0 && max > min && current >= min && current <= max)) {
        throw new Error('Configured NOT rate is outside its allowed range.');
      }
      const span = max - min;
      const midpoint = (min + max) / 2;
      // Slight mean reversion prevents the simulated rate from sticking to an edge.
      const bias = current > midpoint ? -0.18 : 0.18;
      const direction = Math.random() < (0.5 + bias) ? 1 : -1;
      const step = span * (0.004 + Math.random() * 0.016);
      const next = round(Math.max(min, Math.min(max, current + direction * step)), 12);
      await q("UPDATE settings SET value=$1 WHERE key='not_price_current'", [String(next)]);
      await q('INSERT INTO not_rate_history(price) VALUES($1)', [next]);
      await q("DELETE FROM not_rate_history WHERE recorded_at < now()-interval '7 days'");
      lastSnapshotAt = Date.now();
    })().finally(() => { advancing = null; });
  }
  if (advancing) await advancing;
  const s = await settings();
  const min = Number(s.not_price_min) || 0.000210;
  const max = Number(s.not_price_max) || 0.000292;
  const price = Number(s.not_price_current) || ((min + max) / 2);
  if (!(min > 0 && max >= min && price >= min && price <= max)) throw new Error('Configured NOT rate is outside its allowed range.');
  const now = Date.now();
  const [previous] = await q(`SELECT price FROM not_rate_history WHERE recorded_at <= now()-interval '24 hours' ORDER BY recorded_at DESC LIMIT 1`);
  const change = previous && Number(previous.price) > 0 ? ((price / Number(previous.price)) - 1) * 100 : 0;
  const energyRate = Math.max(0.000001, Number(s.energy_to_not_rate) || 0.30);
  return { price: round(price), change: round(change, 2), source: 'Automatic NOT house rate', updatedAt: now, min, max, perNot: round(1 / energyRate, 8), notPerEnergy: energyRate };
}
async function candles(interval='15m') {
  const durations = { '1m': 60000, '15m': 900000, '1h': 3600000, '4h': 14400000, '1d': 86400000 };
  const duration = durations[interval] || durations['15m'];
  const rows = await q(`SELECT price, recorded_at FROM not_rate_history WHERE recorded_at > now()-interval '7 days' ORDER BY recorded_at ASC`);
  const buckets = new Map();
  for (const row of rows) {
    const t = new Date(row.recorded_at).getTime();
    const key = Math.floor(t / duration) * duration;
    const price = Number(row.price);
    const old = buckets.get(key);
    if (!old) buckets.set(key, { open: price, high: price, low: price, close: price, volume: 1 });
    else { old.high = Math.max(old.high, price); old.low = Math.min(old.low, price); old.close = price; old.volume++; }
  }
  return [...buckets.values()].slice(-34).map(x => [x.open, x.high, x.low, x.close, x.volume]);
}
async function setRate(value) {
  const s = await settings();
  const price = Number(value), min = Number(s.not_price_min), max = Number(s.not_price_max);
  if (!Number.isFinite(price) || price < min || price > max) throw new Error(`NOT rate must be between ${min} and ${max} USD.`);
  await q("UPDATE settings SET value=$1 WHERE key='not_price_current'", [String(price)]);
  await q('INSERT INTO not_rate_history(price) VALUES($1)', [price]);
  lastSnapshotAt = Date.now();
  return price;
}
module.exports = { rate, candles, setRate };
