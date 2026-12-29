import { api } from "./web-api.js";
import { num, card, act, esc, fail } from "./web-utils.js";
import { tg, notify, haptic, tap, openLink } from "./web-telegram.js";
import chart from "./web-page-chart.js";
import { icon } from "./web-icons.js";
const LABEL = { queued: "Queued", sending: "Sending", review: "Being checked", paid: "Paid", rejected: "Refunded" };
export default async function cash({ el, me, every, reload }) {
  const list = await api("/withdrawals"), s = me.settings;
  el.innerHTML = `<div class="row cash-head"><b>Cash wallet</b><a class="developer-credit" href="${esc(s.developer_link||'#')}" target="_blank" rel="noopener">Developed By <b>Vandal Tech</b><span class="verified-mark">✓</span></a></div><div class="card cash-hero"><b>${icon('notcoin',26)} NOTCOIN wallet</b><small>Available balance</small><strong class="big">${Number(me.notBalance||0).toFixed(6)} NOT</strong></div>
    <div class="card"><div class="row"><b>${icon('energy',22)} Convert ENERGY to ${icon('notcoin',22)} NOTCOIN</b><span class="designed-icon mini">${cashIcon('swap')}</span></div><small>Fixed conversion rate · 100 ENERGY = 30 NOTCOIN</small><input id="energy" type="number" min="0" step="0.01" placeholder="ENERGY amount"><div class="price-preview"><small>Estimated NOTCOIN received</small><b id="estimate">— NOT</b><small id="live-rate">${me.rate ? `Live · ${me.rate.source || 'Market feed'}` : 'Connecting to live market…'}</small></div><button class="wide" id="convert">Convert to NOTCOIN</button></div>
    <div class="card"><b>Withdraw NOTCOIN</b><small>${Number(s.withdrawals_open)===1?'Withdrawals are open':'Withdrawals are currently closed'} · Minimum ${s.min_withdraw} NOT · Maximum ${s.max_withdraw} NOT · Fee ${s.fee*100}%</small><input id="amt" type="number" inputmode="decimal" value="${s.min_withdraw}"><input id="wallet" placeholder="UQ… / EQ…"><button class="wide" id="open-withdraw" ${Number(s.withdrawals_open)!==1?'disabled':''}>Withdraw</button></div>
    <div class="section-title">Recent withdrawals</div>${list.map(w=>`<button class="card history-row" data-history="${esc(JSON.stringify(w))}"><span><b>${Number(w.amount).toFixed(6)} NOT</b><small>${new Date(w.created_at).toLocaleString()}</small></span><b>${LABEL[w.status]||esc(w.status)}　›</b></button>`).join('') || '<div class="card">No withdrawals yet.</div>'}<div id="chart"></div>`;
  el.querySelectorAll('[data-history]').forEach(b=>b.onclick=()=>detailPage(JSON.parse(b.dataset.history)));
  let currentRate = me.rate;
  const amount=el.querySelector('#energy'), estimate=el.querySelector('#estimate');
  const refreshRate=async()=>{try{const r=await api('/rate');currentRate=r.rate;if(el.isConnected)el.querySelector('#live-rate').textContent=currentRate?`Fixed rate · ${Number(currentRate.notPerEnergy||0.30)*100} NOTCOIN per 100 ENERGY`:'Conversion rate unavailable';calc();}catch(e){}};
  const calc=()=>{const n=Number(amount.value||0);estimate.textContent=currentRate&&n>0?(n/currentRate.perNot).toFixed(6)+' NOT':'— NOT';};
  amount.oninput=calc; refreshRate(); every(refreshRate,30000);
  act(el.querySelector('#convert'),()=>api('/convert',{amount:amount.value}),()=>{notify('ENERGY converted to NOTCOIN.');reload();});
  el.querySelector('#open-withdraw').onclick=()=>{
    const amt=Math.floor(Number(el.querySelector('#amt').value)*1e4)/1e4, wallet=el.querySelector('#wallet').value.trim();
    if(!(amt>=s.min_withdraw&&amt<=s.max_withdraw)) return notify(`Enter ${s.min_withdraw} to ${s.max_withdraw} NOT.`);
    if(!/^(UQ|EQ)[\w-]{46}$/.test(wallet)) return notify('Enter a valid UQ or EQ address.');
    if(amt>Number(me.notBalance||0)) return notify('Not enough NOTCOIN. Convert ENERGY first.');
    withdrawSheet(amt,wallet,s.fee,reload);
  };
  chart(el.querySelector('#chart'),me.rate,every);
}
function cashIcon(n){return `<svg viewBox="0 0 32 32"><defs><linearGradient id="cashg" x2="0" y2="1"><stop stop-color="#cdfbdf"/><stop offset="1" stop-color="#17cc5f"/></linearGradient></defs><rect x="1" y="1" width="30" height="30" rx="10" fill="url(#cashg)"/><path d="M7 16h17m-6-6 6 6-6 6" stroke="white" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`}

// Bottom sheet shown after tapping Withdraw: confirm the details, then swipe.
function withdrawSheet(amount, wallet, fee, reload) {
  const net = Math.floor(amount * (1 - fee) * 1e4) / 1e4;
  const box = document.createElement("div"); box.className = "sheet-back";
  box.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Confirm withdrawal"><h2>Confirm withdrawal</h2>
    <div class="line"><span>Amount</span><b>${amount} NOT</b></div><div class="line"><span>You receive</span><b>${net} NOT</b></div>
    <div class="line"><span>To</span><b class="addr">${esc(wallet)}</b></div>
    <div class="swipe"><div class="swipe-trail"></div><i role="button" tabindex="0" aria-label="Swipe or press Enter to withdraw">➜</i><span>Swipe to withdraw</span></div>
    <button class="wide soft-btn" data-close>Cancel</button></div>`;
  document.body.append(box);
  const bar = box.querySelector(".swipe"), knob = bar.querySelector("i"), trail = bar.querySelector(".swipe-trail"), label = bar.querySelector("span"), cancel = box.querySelector("[data-close]");
  let start = null, dx = 0, busy = false;
  const max = () => bar.clientWidth - knob.offsetWidth - 8;
  const move = (x) => { dx = x; knob.style.transform = `translateX(${x}px)`; trail.style.width = x ? x + knob.offsetWidth / 2 + "px" : "0px"; label.style.opacity = 1 - Math.min(1, (3 * x) / max()); };
  const reset = () => { start = null; bar.classList.remove("dragging"); move(0); };
  const close = () => { if (!busy) box.remove(); };
  const submit = async () => {
    if (busy) return; busy = true; cancel.disabled = true; bar.classList.remove("dragging"); move(max()); label.textContent = "Sending…"; label.style.opacity = 1;
    try { await api("/withdraw", { amount, wallet }); haptic("success"); box.remove(); notify("Withdrawal queued."); reload(); }
    catch (e) { busy = false; cancel.disabled = false; label.textContent = "Swipe to withdraw"; reset(); fail(e); }
  };
  cancel.onclick = close;
  box.onclick = (e) => { if (e.target === box) close(); };
  knob.onpointerdown = (e) => { if (busy) return; start = e.clientX; bar.classList.add("dragging"); knob.setPointerCapture(e.pointerId); tap(); };
  knob.onpointermove = (e) => { if (start !== null) move(Math.max(0, Math.min(e.clientX - start, max()))); };
  knob.onpointercancel = reset;
  knob.onpointerup = () => { if (start === null) return; start = null; if (dx >= max() * 0.9) submit(); else reset(); };
  knob.onkeydown = (e) => { if (e.key === "Enter") submit(); };
}
const STATUS_NOTE = { queued: "Waiting to be sent.", sending: "Being sent now.", review: "We are checking this payment. Your request is saved.", paid: "Sent to your wallet.", rejected: "Not sent. The amount went back to your balance." };
// Full page for one withdrawal. Telegram's back button returns to the wallet.
function detailPage(w) {
  const page = document.createElement("div"); page.className = "detail-page";
  const when = (d) => (d ? new Date(d).toLocaleString() : "—"), not = (n) => (n == null ? "—" : Number(n).toFixed(6) + " NOT");
  const rows = [["Request number", "#" + w.id], ["Amount", not(w.amount)], ["Fee", not(w.fee)], ["You receive", not(w.net)], ["Requested", when(w.created_at)], ["Last update", when(w.updated_at)]];
  const hex = /^[0-9a-f]{64}$/i.test(w.tx_hash || "");
  page.innerHTML = `<button class="soft-btn" data-back>← Back</button>
    <div class="card center"><b class="big">${not(w.amount)}</b><span class="pill">${LABEL[w.status] || esc(w.status)}</span><p>${STATUS_NOTE[w.status] || ""}</p></div>
    <div class="card">${rows.map(([k, v]) => `<div class="line"><span>${k}</span><b>${v}</b></div>`).join("")}</div>
    <div class="card"><small>Wallet address</small><b class="addr">${esc(w.wallet)}</b><button class="wide" data-copy="${esc(w.wallet)}">Copy address</button></div>
    ${w.tx_hash ? `<div class="card"><small>Transaction</small><b class="addr">${esc(w.tx_hash)}</b><button class="wide" data-copy="${esc(w.tx_hash)}">Copy transaction ID</button>${hex ? '<button class="wide" data-explore>View on Tonviewer</button>' : ""}</div>` : ""}`;
  document.body.append(page);
  const close = () => { page.remove(); try { tg.BackButton.offClick(close); tg.BackButton.hide(); } catch (e) {} };
  try { tg.BackButton.onClick(close); tg.BackButton.show(); } catch (e) {}
  page.querySelector("[data-back]").onclick = close;
  page.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => navigator.clipboard.writeText(b.dataset.copy).then(() => notify("Copied"))));
  const x = page.querySelector("[data-explore]"); if (x) x.onclick = () => openLink("https://tonviewer.com/transaction/" + w.tx_hash);
}
