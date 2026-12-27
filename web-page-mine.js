import { api } from "./web-api.js";
import { num, act, clock } from "./web-utils.js";
import { icon } from "./web-icons.js";
import chart from "./web-page-chart.js";
export default function mine({ el, me, go, every, reload }) {
  el.innerHTML = `<div class="row"><div><b>Pixel Coins</b><small>Mine ENERGY, power it up</small></div><b>${icon("energy", 24)} ${num(me.energy)}</b></div>
    ${me.isAdmin ? `<button class="wide" id="admin">Admin panel</button>` : ""}
    <div class="hero"><b>Your rig is live</b><br>Invite a friend and power up</div>
    <p>My look: ${["Sky", "Night", "Gold"].map((l) => `<a data-l="${l}">${l}</a>`).join(" · ")}</p>
    <div class="card center"><div class="ring"><div><b class="big">${num(me.energy)}</b>ENERGY</div></div><p>${num(me.perDay)} ENERGY a day</p></div>
    <div class="card row"><div><b>Mining</b><small id="time"></small></div><button id="claim">Claim</button></div>
    <button class="wide" id="bonus" ${me.bonusUsed ? "disabled" : ""}>Daily bonus +${num(me.settings.daily_bonus)} ENERGY</button>
    <div class="grid">${[["gh", me.gh, "Power (PC)"], ["energy", me.energy, "ENERGY"], ["friends", me.friends, "Friends"]].map(([i, v, t]) => `<div class="card">${icon(i)}<br><b>${num(v)}</b><small>${t}</small></div>`).join("")}</div>
    <button class="wide" id="shop">Get more PC</button><div id="chart"></div>`;
  const $ = (s) => el.querySelector(s);
  if (me.isAdmin) $("#admin").onclick = () => go("admin");
  $("#shop").onclick = () => go("shop");
  el.querySelectorAll("[data-l]").forEach((a) => (a.onclick = () => { document.body.dataset.look = a.dataset.l; try { localStorage.setItem("nm_look", a.dataset.l); } catch (e) {} }));
  act($("#claim"), () => api("/claim", {}), reload);
  act($("#bonus"), () => api("/bonus", {}), reload);
  every(() => { const left = me.nextClaim - Date.now(); $("#time").textContent = left > 0 ? "Next claim in " + clock(left) : "Ready to claim"; $("#claim").disabled = left > 0; }, 1000);
  chart($("#chart"), me.rate, every);
}
