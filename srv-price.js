// Live NOT price and candles. ENERGY is pegged to GRAM, so ENERGY per NOT follows the market.
const ENERGY_PER_GRAM = 69444;
let cache = null, at = 0;
async function rate() {
  if (cache && Date.now() - at < 60000) return cache;
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=notcoin,the-open-network&vs_currencies=usd&include_24hr_change=true', { signal: AbortSignal.timeout(8000) });
    const d = await r.json(), n = d.notcoin.usd, g = d['the-open-network'].usd;
    if (!(n > 0 && g > 0)) throw new Error('bad price');
    cache = { price: n, change: d.notcoin.usd_24h_change || 0, perNot: Math.max(1, Math.round(ENERGY_PER_GRAM * n / g)), notPerGram: g / n };
    at = Date.now();
  } catch (e) { console.error('Price:', e.message); if (Date.now() - at > 900000) cache = null; }
  return cache; // null = no fresh price, so withdrawals pause
}
async function candles(interval) {
  const i = ['1m', '15m', '1h', '4h', '1d'].includes(interval) ? interval : '15m';
  const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=NOTUSDT&interval=${i}&limit=34`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('Chart feed ' + r.status);
  return (await r.json()).map((k) => k.slice(1, 6).map(Number)); // open, high, low, close, volume
}
module.exports = { rate, candles };
