// Pixel Coins house-rate simulator. Rate moves occasionally, not on every request.
const { settings } = require('./srv-db');
let cache = null, nextChange = 0;
function round(n, d=9) { return Number(n.toFixed(d)); }
async function rate() {
  const now = Date.now();
  if (!cache || now >= nextChange) {
    const s = await settings();
    const min = Math.max(0.000001, Number(s.not_price_min) || 0.000210);
    const max = Math.max(min, Number(s.not_price_max) || 0.000294);
    const previous = cache?.price || (min + max) / 2;
    // A bounded random walk: occasional gentle movement, with a small chance of a larger move.
    const span = max - min;
    const step = (Math.random() - 0.5) * span * (Math.random() < 0.16 ? 0.34 : 0.10);
    const price = Math.min(max, Math.max(min, previous + step));
    const change = cache ? ((price / previous) - 1) * 100 : 0;
    cache = { price: round(price, 9), change: round(change, 2), source: 'Pixel Coins task rate', updatedAt: now, min, max };
    nextChange = now + (15 + Math.floor(Math.random() * 31)) * 60 * 1000;
  }
  // ENERGY conversion is deliberately independent from the task price feed.
  const current = await settings();
  const energyRate = Math.max(0.000001, Number(current.energy_to_not_rate) || 0.30);
  return { ...cache, perNot: round(1 / energyRate, 8), notPerEnergy: energyRate };
}
async function candles(interval) {
  const n = await rate(); const count = 34; const rows = []; let v = n.price * (1 + (Math.random() - .5) * .025);
  for (let i=0;i<count;i++) { const o=v; const c=Math.min(n.max,Math.max(n.min,o+(Math.random()-.49)*(n.max-n.min)*.08)); const h=Math.min(n.max,Math.max(o,c)*(1+Math.random()*.008)); const l=Math.max(n.min,Math.min(o,c)*(1-Math.random()*.008)); rows.push([o,h,l,c,Math.round(100+Math.random()*900)]); v=c; }
  return rows;
}
module.exports = { rate, candles };
