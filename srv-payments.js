// PTExchange. The API key stays on the server.
// CHECK the response field names against a real reply from PTExchange (their notes do not show them).
const { settings } = require('./srv-db');
async function call(path, body) {
  const ptx_key = String((await settings()).ptx_key || '').trim();
  if (!ptx_key) throw Object.assign(new Error('PTExchange key is not set in the admin panel.'), { rejected: true });
  const res = await fetch('https://ptexchange-api.vercel.app' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: ptx_key, ...body }), signal: AbortSignal.timeout(30000) });
  const text = await res.text().catch(() => '');
  let j; try { j = JSON.parse(text) || {}; } catch (e) { j = { raw: text.slice(0, 200) }; }
  if (!res.ok || j.success === false || j.ok === false || j.error) {
    const why = j.error?.message || j.error || j.message || j.raw || 'no reason given';
    const e = new Error('HTTP ' + res.status + ': ' + (typeof why === 'string' ? why : JSON.stringify(why))); e.rejected = res.status < 500; throw e;
  }
  const out = { ...j, ...(j.data || j.result || j.deposit || {}) }; delete out.api_key;
  return out;
}
async function oxa(path, body) {
  const { oxapay_key } = await settings();
  if (!oxapay_key) throw new Error('OxaPay merchant key is not set in the admin panel.');
  const res = await fetch('https://api.oxapay.com/v1/payment' + path, { method: body ? 'POST' : 'GET', headers: { merchant_api_key: oxapay_key, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.data) throw new Error(j.error?.message || j.message || 'OxaPay ' + res.status);
  return j.data;
}
module.exports = {
  // White-label: the address is shown inside the app, no payment page. Amount and coin are both GRAM.
  createDeposit: async (amount, orderId) => {
    const d = await oxa('/white-label', { amount: Number(amount), currency: 'GRAM', pay_currency: 'GRAM', network: 'TON', lifetime: 60, fee_paid_by_payer: 0, under_paid_coverage: 0, order_id: orderId });
    if (!d.track_id || !d.address) throw new Error('Unexpected OxaPay reply: ' + Object.keys(d).join(','));
    return { id: String(d.track_id), address: d.address, memo: d.memo || null };
  },
  depositStatus: (id) => oxa('/' + encodeURIComponent(id)),
  pay: async (to, amount, comment) => call('/pay/jetton', { to_address: to, jetton_symbol: String((await settings()).payout_symbol).trim().toUpperCase(), amount, comment })
};
