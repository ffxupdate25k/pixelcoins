import { api } from "./web-api.js";
import { openAny, notify } from "./web-telegram.js";
import { esc, num, card, fail, clock } from "./web-utils.js";
export default async function tasks(ctx) {
  const { el, me, every, reload } = ctx;
  const { tasks, order } = await api("/tasks");
  const price = me.settings.click_price;
  el.innerHTML = (order ? card("Payment waiting", `${num(order.clicks)} clicks · ${order.amount} GRAM`, `<button id="view">View</button>`) : "")
    + `<div class="card"><b>Complete tasks, earn PC</b></div>`
    + tasks.map((t) => card(esc(t.title), `+${t.gh} PC`, `<button data-id="${t.id}" data-url="${esc(t.url)}" ${t.done ? "disabled" : ""}>${t.done ? "Done" : "Go"}</button>`)).join("")
    + `<div class="card"><b>Create task</b><small>${price} GRAM per click, minimum 500</small><input id="url" placeholder="https://t.me/…">
       <div class="tabs">${[500, 1500, 3000, 10000].map((n) => `<button data-n="${n}">${num(n)}<br>${(n * price).toFixed(2)}</button>`).join("")}</div></div>`;
  el.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => {
    openAny(b.dataset.url); b.disabled = true; b.textContent = "Checking";
    setTimeout(() => api("/tasks/" + b.dataset.id, {}).then(reload, fail), 10000);
  }));
  el.querySelectorAll("[data-n]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { payment(ctx, await api("/order", { url: el.querySelector("#url").value.trim(), clicks: Number(b.dataset.n) })); }
    catch (e) { b.disabled = false; fail(e); }
  }));
  if (order) el.querySelector("#view").onclick = () => payment(ctx, order);
}
function payment({ el, every, reload }, o) {
  el.innerHTML = `<div class="card center"><small>Send exactly, in one payment</small><b class="big">${o.amount} GRAM</b>
    <input readonly value="${esc(o.address)}"><button class="wide" id="copy">Copy address</button>
    <p>🟢 Live status</p><div class="steps"><i class="on">Waiting</i><i id="s1">Detected</i><i id="s2">Completed</i></div><p id="exp"></p></div>
    <button class="wide" id="back">Back to tasks</button>`;
  el.querySelector("#copy").onclick = () => navigator.clipboard.writeText(o.address).then(() => notify("Address copied"), () => notify("Press and hold to copy."));
  el.querySelector("#back").onclick = reload;
  let n = 0, finished = false;
  every(async () => {
    if (!el.querySelector("#exp") || finished) return;
    const left = new Date(o.expires_at) - Date.now();
    el.querySelector("#exp").textContent = left > 0 ? "Expires in " + clock(left) : "Expired. Do not send to this address.";
    if (n++ % 10) return;
    const r = await api("/order/" + o.id).catch(() => ({}));
    if (r.status === "detected" || r.status === "completed") el.querySelector("#s1")?.classList.add("on");
    if (r.status === "completed") { finished = true; el.querySelector("#s2")?.classList.add("on"); notify("Payment received. Your task is live."); }
  }, 1000);
}
