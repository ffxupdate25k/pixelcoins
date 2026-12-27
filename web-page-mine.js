import { api } from "./web-api.js";
import { num, act, clock } from "./web-utils.js";
import chart from "./web-page-chart.js";
export default function mine({ el, me, go, every, reload }) {
  el.innerHTML = `<div class="row"><div><b>Pixel Coins</b><small>Mine ENERGY, power it up</small></div><b>💎 ${num(me.energy)}</b></div>
    ${me.isAdmin ? `<button class="wide" id="admin">👑 Admin panel</button>` : ""}
    <div class="hero"><b>Your rig is live</b><br><span>Invite a friend and power up</span></div>
    <p>My look: <a data-l="Sky">Sky</a> · <a data-l="Night">Night</a> · <a data-l="Gold">Gold</a></p>
    <div class="mine-art"><div class="miner">🧑‍🚀<span class="pickaxe">⛏️</span></div><div><b class="big">${num(me.gh)}</b><b>Pixel Coins</b><div class="pill" style="margin-top:10px">⚡ Earn ${num(me.perDay)} ENERGY per day</div></div><span class="coinfloat c1">🪙</span><span class="coinfloat c2">💠</span><span class="coinfloat c3">🪙</span></div>
    <div class="card"><div class="row"><div><b>⛏ Mining in progress...</b><small>Keep mining to earn more!</small></div><b id="time">03:55:27</b></div><div class="progress"><i></i></div></div>
    <button class="wide" id="bonus" ${me.bonusUsed ? "disabled" : ""}>🎁 Daily bonus +${num(me.settings.daily_bonus)} ENERGY</button>
    <div class="grid"><div class="card">⚡<br><b>${num(me.gh)}</b><small>Power (PC)</small></div><div class="card">💎<br><b>${num(me.energy)}</b><small>ENERGY</small></div><div class="card">👥<br><b>${num(me.friends)}</b><small>Friends</small></div></div>
    <button class="wide" id="shop">🚀 Get more PC</button>
    <div class="convert-card row"><div><b>Convert ENERGY to NOTCOIN</b><small>Convert your earned ENERGY first</small></div><button id="convert">Convert</button></div>
    <div id="chart"></div>`;
  const $ = (s) => el.querySelector(s);
  if (me.isAdmin) $("#admin").onclick = () => go("admin");
  $("#shop").onclick = () => go("shop");
  $("#convert").onclick = () => go("cash");
  el.querySelectorAll("[data-l]").forEach((a) => (a.onclick = () => { document.body.dataset.look = a.dataset.l; try { localStorage.setItem("nm_look", a.dataset.l); } catch (e) {} }));
  act($("#bonus"), () => api("/bonus", {}), reload);
  every(() => { const left = me.nextClaim - Date.now(); $("#time").textContent = left > 0 ? clock(left) : "Ready"; }, 1000);
  chart($("#chart"), me.rate, every);
}
