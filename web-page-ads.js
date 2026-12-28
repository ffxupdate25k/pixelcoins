import { api } from "./web-api.js";
import { tg } from "./web-telegram.js";
import { esc, card, fail } from "./web-utils.js";
const load = (src, attrs = {}) => new Promise((ok, no) => {
  if (document.querySelector(`script[src="${src}"]`)) return ok();
  const s = Object.assign(document.createElement("script"), { src, onload: ok, onerror: () => { s.remove(); no(new Error("The ad did not load.")); } });
  Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v)); document.head.append(s);
});
export async function show(a, userId) {
  if (a.key === "adsgram") { await load("https://sad.adsgram.ai/js/sad.min.js"); return window.Adsgram.init({ blockId: a.placement }).show(); }
  if (a.key === "monetag") { await load("https://libtl.com/sdk.js", { "data-zone": a.placement, "data-sdk": "show_" + a.placement }); return window["show_" + a.placement]({ ymid: String(userId) }); }
  // Other networks: their script must define window.showAd_<name>(placement, userId)
  await load(a.script); return window["showAd_" + a.key](a.placement, userId);
}
// Pop-up ads while the app is in use: first after 20s, at most 3 per 15 minutes, 2 minutes apart.
let popups = false;
export async function startPopups() {
  if (popups) return; popups = true;
  try {
    const a = (await api("/ads")).find((x) => x.key === "monetag" && x.placement); if (!a) return;
    await load("https://libtl.com/sdk.js", { "data-zone": a.placement, "data-sdk": "show_" + a.placement });
    window["show_" + a.placement]({ type: "inApp", inAppSettings: { frequency: 3, capping: 0.25, interval: 120, timeout: 20, everyPage: false } });
  } catch (e) { popups = false; }
}
export default async function ads({ el, me, reload }) {
  const list = await api("/ads");
  el.innerHTML = `<div class="card"><b>Watch ads, earn PC</b><small>+${me.settings.ad_gh} PC, ${me.settings.ad_limit} a day per network. PC arrives after the network confirms.</small></div>`
    + list.map((a, i) => card(esc(a.name), a.placement ? "Ready" : "Coming soon", `<button data-i="${i}" ${a.placement ? "" : "disabled"}>Watch</button>`)).join("");
  el.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try { await show(list[b.dataset.i], tg.initDataUnsafe.user.id); setTimeout(reload, 3000); }
    catch (e) { fail(new Error("No ad was completed. Try again later.")); b.disabled = false; }
  }));
}
