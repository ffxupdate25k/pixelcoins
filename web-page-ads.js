import { api } from "./web-api.js";
import { tg, notify } from "./web-telegram.js";
import { esc, num, fail } from "./web-utils.js";
const loading = {};
// Every caller waits for the same load, so a quick tap never runs before the ad script is ready.
const load = (src, attrs = {}) => (loading[src] ||= new Promise((ok, no) => {
  const s = Object.assign(document.createElement("script"), { src, onload: ok, onerror: () => { s.remove(); delete loading[src]; no(new Error("The ad did not load.")); } });
  Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v)); document.head.append(s);
}));
export async function show(a, userId) {
  if (a.key === "adsgram") { await load("https://sad.adsgram.ai/js/sad.min.js"); return window.Adsgram.init({ blockId: a.placement }).show(); }
  if (a.key === "monetag") { await load("https://libtl.com/sdk.js", { "data-zone": a.placement, "data-sdk": "show_" + a.placement }); return window["show_" + a.placement]({ ymid: String(userId) }); }
  // Other networks: their script must define window.showAd_<name>(placement, userId)
  await load(a.script); return window["showAd_" + a.key](a.placement, userId);
}
// Shows one ad and tells the server when it finished. Resolves to { counted, waiting }.
export async function watch(a, userId) {
  const { id } = await api("/ads/start", { key: a.key });
  try { await show(a, userId); }
  catch (e) { await api("/ads/cancel", { id }).catch(() => {}); throw e; }
  return api("/ads/done", { id });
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
  const [all, today] = await Promise.all([api("/ads"), api("/ads/today")]);
  const list = all.filter((a) => a.placement);
  const per = Number(me.settings.ad_reward_not || 5), limit = Number(me.settings.ad_limit);
  const seen = (a) => Number(today.find((t) => t.key === a.key)?.n || 0);
  const total = limit * list.length, done = list.reduce((n, a) => n + Math.min(seen(a), limit), 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  el.innerHTML = `<div class="card ad-hero"><span class="play">▶</span><div><b>Earn NOT by watching ads</b><small>Each completed ad adds NOTCOIN directly to your wallet.</small></div><span class="pill">+${num(per)} NOT</span></div>
    <div class="card mine-card"><div class="row"><div><small>Today’s progress</small><b class="big">${done} <small>/ ${total}</small></b></div><div class="donut" style="--p:${pct}"><span>${pct}%</span></div></div>
      <div class="row"><small>Daily ads completed</small><b>${done} / ${total}</b></div><div class="track"><i style="width:${pct}%"></i></div>
      <div class="three">${[[total - done, "Ads left today"], [num(done * per), "NOT earned today"], [num(per), "NOT per ad"]].map(([v, t]) => `<div><b>${v}</b><small>${t}</small></div>`).join("")}</div>
      <small class="center">The reward is added when you finish the ad.</small></div>
    ${list.map((a, i) => { const n = Math.min(seen(a), limit); return `<div class="card"><div class="row"><b>${esc(a.name)}</b><b>${n} / ${limit}</b></div><div class="track"><i style="width:${limit ? (n / limit) * 100 : 0}%"></i></div><button class="wide" data-i="${i}" ${n >= limit ? "disabled" : ""}>${n >= limit ? "Done for today" : "▶ Watch an ad and earn"}</button></div>`; }).join("") || '<div class="card">No ads are available yet.</div>'}
    <div class="card"><b>How it works</b>${["Tap Watch an ad", "Watch until the ad finishes", "Your NOTCOIN balance updates"].map((t, i) => `<div class="step"><span>${i + 1}</span>${t}</div>`).join("")}</div>`;
  el.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await watch(list[b.dataset.i], tg.initDataUnsafe.user.id);
      if (r.counted) { notify("Ad counted."); return reload(); }
      notify(r.waiting ? "Waiting for the ad network to confirm this view." : "This view was not counted. Watch the whole ad, within your daily limit.");
      setTimeout(reload, 3000);
    }
    catch (e) { fail(new Error("No ad was completed. Try again later.")); b.disabled = false; }
  }));
}
