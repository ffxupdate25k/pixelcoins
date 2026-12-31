// Live NOT/USDT market data from Binance public market endpoints.
const { settings } = require('./srv-db');
let cache = null, cachedAt = 0;
const BASE = 'https://api.binance.com/api/v3';
async function getJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const r = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`Market feed HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}
function round(n, d=9) { return Number(Number(n).toFixed(d)); }
async function rate() {
  const now = Date.now();
  if (!cache || now - cachedAt > 15000) {
    try {
      const market = await getJson(`${BASE}/ticker/24hr?symbol=NOTUSDT`);
      const price = Number(market.lastPrice), previous = Number(market.prevClosePrice);
      if (!Number.isFinite(price) || price <= 0) throw new Error('Invalid Binance market price');
      cache = { price: round(price, 10), change: round(Number(market.priceChangePercent) || (previous ? (price/previous-1)*100 : 0), 2), source: 'Binance NOT/USDT', updatedAt: now };
    } catch (binanceError) {
      const fallback = await getJson('https://api.coingecko.com/api/v3/simple/price?ids=notcoin&vs_currencies=usd&include_24hr_change=true');
      const price = Number(fallback?.notcoin?.usd);
      if (!Number.isFinite(price) || price <= 0) throw binanceError;
      cache = { price: round(price, 10), change: round(Number(fallback.notcoin.usd_24h_change) || 0, 2), source: 'CoinGecko NOT/USD', updatedAt: now };
    }
    cachedAt = now;
  }
  const s = await settings();
  const energyRate = Math.max(0.000001, Number(s.energy_to_not_rate) || 0.30);
  return { ...cache, perNot: round(1 / energyRate, 8), notPerEnergy: energyRate };
}
async function candles(interval='15m') {
  const allowed = new Set(['1m','15m','1h','4h','1d']);
  const i = allowed.has(interval) ? interval : '15m';
  const rows = await getJson(`${BASE}/klines?symbol=NOTUSDT&interval=${i}&limit=34`);
  return rows.map(r => [Number(r[1]), Number(r[2]), Number(r[3]), Number(r[4]), Number(r[5])]);
}
module.exports = { rate, candles };
