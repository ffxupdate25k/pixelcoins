// Live NOTCOIN pricing with independent fallbacks. Never invent a rate when all feeds fail.
let cache = null, at = 0;
async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error('Feed HTTP ' + r.status);
  return r.json();
}
async function rate() {
  if (cache && Date.now() - at < 30000) return cache;
  let notUsd = 0, gramUsd = 0, change = 0, source = '';
  // Binance is usually the fastest source; CoinGecko is the independent fallback.
  try {
    const [n, t] = await Promise.all([
      json('https://api.binance.com/api/v3/ticker/24hr?symbol=NOTUSDT'),
      json('https://api.binance.com/api/v3/ticker/price?symbol=GRAMUSDT')
    ]);
    notUsd = Number(n.lastPrice); gramUsd = Number(t.price); change = Number(n.priceChangePercent || 0); source = 'Binance';
  } catch (e) {
    try {
      const d = await json('https://api.coingecko.com/api/v3/simple/price?ids=notcoin,the-open-network&vs_currencies=usd&include_24hr_change=true');
      notUsd = Number(d?.notcoin?.usd); gramUsd = Number(d?.['the-open-network']?.usd);
      change = Number(d?.notcoin?.usd_24h_change || 0); source = 'CoinGecko';
    } catch (e2) { console.error('Live price feeds:', e.message, e2.message); }
  }
  if (notUsd > 0 && gramUsd > 0) {
    // GRAM is the renamed TON asset; calculate the live cross-rate from GRAM/USDT and NOT/USDT.
    const notPerGram = gramUsd / notUsd;
    cache = { price: notUsd, gramPrice: gramUsd, change, perNot: Math.max(1, Math.round(69444 * notUsd / gramUsd)), notPerGram, source, updatedAt: Date.now() };
    at = Date.now();
  }
  return cache;
}
async function candles(interval) {
  const i = ['1m', '15m', '1h', '4h', '1d'].includes(interval) ? interval : '15m';
  const r = await json(`https://api.binance.com/api/v3/klines?symbol=NOTUSDT&interval=${i}&limit=34`);
  return r.map((k) => k.slice(1, 6).map(Number));
}
module.exports = { rate, candles };
