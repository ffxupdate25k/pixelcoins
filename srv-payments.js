// PTExchange. The API key stays on the server.
// CHECK the response field names against a real reply from PTExchange (their notes do not show them).
const { settings } = require('./srv-db');
async function call(path, body) {
  const { ptx_key } = await settings();
  if (!ptx_key) throw Object.assign(new Error('PTExchange key is not set in the admin panel.'), { rejected: true });
  const res = await fetch('https://ptexchange-api.vercel.app' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: ptx_key, ...body }), signal: AbortSignal.timeout(30000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.success === false || j.ok === false) { const e = new Error(j.error || j.message || 'PTExchange ' + res.status); e.rejected = res.status < 500; throw e; }
  return { ...j, ...(j.data || j.deposit || {}) };
}
module.exports = {
  createDeposit: async (amount, orderId) => {
    const d = await call('/deposit/create', { token: 'GRAM', amount: String(amount), currency: 'GRAM', duration: 'temporary', order_id: orderId });
    const id = d.deposit_id || d.id, address = d.address || d.deposit_address;
    if (!id || !address) throw new Error('Unexpected deposit reply: ' + Object.keys(d).join(','));
    return { id, address };
  },
  depositStatus: (id) => call('/deposit/status', { deposit_id: id }),
  pay: async (to, amount, comment) => call('/pay/jetton', { to_address: to, jetton_symbol: (await settings()).payout_symbol, amount, comment })
};
