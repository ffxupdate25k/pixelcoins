import { api } from "./web-api.js";
import { num, card, act } from "./web-utils.js";
export default function shop({ el, me, reload }) {
  el.innerHTML = `<div class="card"><b>Shop</b><small>You have ${num(me.energy)} ENERGY</small></div>`
    + me.packs.map((p, i) => card(num(p.gh) + " PC", "+" + num(p.gh * 0.003) + " ENERGY a day", `<button data-i="${i}">${num(p.cost)} ENERGY</button>`)).join("");
  el.querySelectorAll("[data-i]").forEach((b) => act(b, () => api("/buy", { pack: Number(b.dataset.i) }), reload));
}
