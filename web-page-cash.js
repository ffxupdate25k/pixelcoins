import { api } from "./web-api.js";
import { num, card, act } from "./web-utils.js";
import { notify } from "./web-telegram.js";
import chart from "./web-page-chart.js";
const LABEL = { queued: "Queued", sending: "Sending", review: "Being checked", paid: "Paid", rejected: "Refunded" };
export default async function cash({ el, me, every, reload }) {
  const list = await api("/withdrawals"), s = me.settings, perNot = Number(me.rate?.perNot || 0);
  el.innerHTML = `<div class="hero"><div style="font-size:38px">💳</div><b>Cash out NOTCOIN</b><small>Convert your ENERGY to NOTCOIN, then withdraw to your wallet.</small></div>
    <div class="card"><b>Convert ENERGY to NOTCOIN</b><small>Your ENERGY balance: ${num(me.energy)} ENERGY</small>
      <div class="row" style="margin-top:12px"><span>ENERGY</span><b>→</b><span>NOTCOIN</span></div>
      <input id="energy" type="number" min="0" step="0.0001" placeholder="Enter ENERGY amount">
      <div class="row"><small>Estimated NOTCOIN</small><b id="estimate">0 NOT</b></div>
      <small>${perNot ? `${num(perNot)} ENERGY = 1 NOTCOIN` : "Live rate unavailable"}</small>
      <button class="wide" id="convert" ${perNot ? "" : "disabled"}>Convert to NOTCOIN</button></div>
    <div class="card"><b>Cash out NOTCOIN</b><small>Minimum ${s.min_withdraw} NOT, fee ${s.fee * 100}%. You have <b>${Number(me.notcoin||0).toFixed(8)} NOTCOIN</b>.</small>
      <input id="amt" type="number" inputmode="decimal" min="${s.min_withdraw}" value="${s.min_withdraw}">
      <input id="wallet" placeholder="TON wallet address (UQ… / EQ…)"><button class="wide" id="send">Withdraw</button></div>`
    + list.map((w) => card(num(w.amount) + " NOT", new Date(w.created_at).toLocaleString(), `<b>${LABEL[w.status]}</b>`)).join("") + `<div id="chart"></div>`;
  const $ = q => el.querySelector(q);
  $("#energy").oninput = () => { const n = Number($("#energy").value||0); $("#estimate").textContent = perNot>0 ? (n/perNot).toFixed(8)+" NOT" : "—"; };
  act($("#convert"), () => api("/convert", { energy: $("#energy").value }),
    (r) => { notify(`Converted ${r.energy} ENERGY to ${r.notcoin} NOTCOIN.`); reload(); });
  act($("#send"), () => api("/withdraw", { amount: $("#amt").value, wallet: $("#wallet").value.trim() }),
    () => { notify("NOTCOIN withdrawal queued."); reload(); });
  chart($("#chart"), me.rate, every);
}
