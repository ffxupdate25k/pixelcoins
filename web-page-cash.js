import { api } from "./web-api.js";
import { num, card, act } from "./web-utils.js";
import { notify } from "./web-telegram.js";
import chart from "./web-page-chart.js";
const LABEL = { queued: "Queued", sending: "Sending", review: "Being checked", paid: "Paid", rejected: "Refunded" };
export default async function cash({ el, me, every, reload }) {
  const list = await api("/withdrawals"), s = me.settings;
  el.innerHTML = `<div class="card"><b>Cash out NOTCOIN</b><small>Minimum ${s.min_withdraw} NOT, fee ${s.fee * 100}%. You have ${num(me.energy)} ENERGY.</small>
    <input id="amt" type="number" inputmode="decimal" value="${s.min_withdraw}"><input id="wallet" placeholder="UQ… / EQ…"><button class="wide" id="send">Withdraw</button></div>`
    + list.map((w) => card(num(w.amount) + " NOT", new Date(w.created_at).toLocaleString(), `<b>${LABEL[w.status]}</b>`)).join("") + `<div id="chart"></div>`;
  act(el.querySelector("#send"), () => api("/withdraw", { amount: el.querySelector("#amt").value, wallet: el.querySelector("#wallet").value.trim() }),
    () => { notify("Withdrawal queued."); reload(); });
  chart(el.querySelector("#chart"), me.rate, every);
}
