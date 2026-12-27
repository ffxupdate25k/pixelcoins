import { api } from "./web-api.js";
import { openAny, notify } from "./web-telegram.js";
import { esc, num, card, fail, clock } from "./web-utils.js";
export default async function tasks(ctx) {
  const { el, me, go, every, reload } = ctx;
  const { tasks, order } = await api("/tasks");
  el.innerHTML = `<div class="hero"><div style="font-size:38px">📋</div><b>Available Tasks</b><small>Complete simple tasks and earn NOTCOIN rewards.</small></div>
    <button class="wide" id="create">＋ Create Task</button>
    ${order ? card("Payment waiting", `${num(order.clicks)} users · ${order.amount} GRAM · ${num(order.reward_not_per_user)} NOT per user`, `<button id="view">View payment</button>`) : ""}
    <div class="section-title">Available Tasks</div>
    ${tasks.length ? tasks.map((t) => `<div class="card task-row"><div><b>${esc(t.title)}</b><small>👥 ${num(t.max_clicks || 0)} users · ${num(t.clicks)} completed</small><div class="task-reward">+${Number(t.reward_not_per_user || 0).toFixed(8).replace(/0+$/,'').replace(/\.$/,'')} NOTCOIN / user</div></div><button data-id="${t.id}" data-url="${esc(t.url)}" ${t.done || t.clicks >= t.max_clicks ? "disabled" : ""}>${t.done ? "Done" : "Start"}</button></div>`).join("") : `<div class="card center"><div style="font-size:38px">❄️</div><b>No available tasks yet</b><small>Check back soon or create a task.</small></div>`}`;
  el.querySelector("#create").onclick = () => go("createTask");
  el.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => {
    openAny(b.dataset.url); b.disabled = true; b.textContent = "Checking";
    setTimeout(() => api("/tasks/" + b.dataset.id, {}).then(reload, fail), 10000);
  }));
  if (order) el.querySelector("#view").onclick = () => payment(ctx, order);
}
export async function createTask(ctx) {
  const { el, me, every, reload, go } = ctx;
  const { order } = await api("/tasks");
  const price = Number(me.settings.click_price || 0.003), rate = Number(me.rate?.notPerGram || 0);
  el.innerHTML = `<button id="back">← Back to tasks</button><div class="hero"><div style="font-size:42px">🚀</div><b class="big">Create Task</b><small>Set your task details and get rewards when users complete it.</small></div>
    ${order ? card("Pending payment", `${order.amount} GRAM · ${order.clicks} users`, `<button id="view">View payment</button>`) : ""}
    <div class="card"><b>Task details</b><input id="title" maxlength="80" placeholder="Task name (e.g. Join our Telegram channel)"><input id="url" placeholder="https://t.me/yourchannel">
      <div class="section-title">Users needed</div><div class="tabs">${[50,100,250,500,1000].map(n=>`<button data-users="${n}">${num(n)}<small>users</small></button>`).join("")}</div>
      <div class="row" style="margin-top:14px"><span>Users required</span><b id="users">50</b></div>
      <div class="row" style="margin-top:10px"><span>Payment (GRAM)</span><b id="amount">${(50*price).toFixed(3)} GRAM</b></div>
      <div class="row" style="margin-top:10px"><span>Reward per user</span><b id="reward">${(price*rate).toFixed(8)} NOT</b></div>
      <small>0.003 GRAM per user · Minimum order: 50 users. Reward per user is calculated using the live NOTCOIN rate.</small>
      <button class="wide" id="pay">Continue to payment</button></div>`;
  let users = 50;
  const $ = s => el.querySelector(s);
  $("#back").onclick = () => go("tasks");
  const update = () => { $("#users").textContent = num(users); $("#amount").textContent = (users*price).toFixed(3)+" GRAM"; $("#reward").textContent = (price*rate).toFixed(8)+" NOT"; };
  el.querySelectorAll("[data-users]").forEach(b=>b.onclick=()=>{users=Number(b.dataset.users);update();});
  if (order) $("#view").onclick = () => payment(ctx, order);
  $("#pay").onclick = async () => {
    const title=$("#title").value.trim(), url=$("#url").value.trim();
    if(!title || !/^https:\/\/\S{4,200}$/.test(url)){notify("Enter a task name and a valid HTTPS link.");return;}
    $("#pay").disabled=true;
    try { payment(ctx, await api("/order",{title,url,clicks:users})); }
    catch(e){$("#pay").disabled=false;fail(e);}
  };
}
function payment({ el, every, reload, go }, o) {
  el.innerHTML = `<div class="card center"><small>Send exactly, in one GRAM payment</small><b class="big">${o.amount} GRAM</b><p>${num(o.clicks)} users required</p><div class="pill">Reward: ${Number(o.reward_not_per_user||0).toFixed(8)} NOTCOIN per user</div>
    <input readonly value="${esc(o.address)}"><button class="wide" id="copy">Copy address</button>
    <p>🟢 Live payment status</p><div class="steps"><i class="on">Waiting</i><i id="s1">Detected</i><i id="s2">Completed</i></div><p id="exp"></p></div>
    <button class="wide" id="back">Back to tasks</button>`;
  el.querySelector("#copy").onclick = () => navigator.clipboard.writeText(o.address).then(() => notify("Address copied"), () => notify("Press and hold to copy."));
  el.querySelector("#back").onclick = () => go ? go("tasks") : reload();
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
