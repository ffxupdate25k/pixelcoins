import { api } from "./web-api.js";
import { esc, num, card, fail } from "./web-utils.js";
import { notify, confirmBox } from "./web-telegram.js";
const TABS = ["overview", "users", "tasks", "orders", "payouts", "channels", "ads", "settings", "broadcast"];
let tab = "overview";
const form = (fields, label) => `<div class="card">${fields.map(([k, p, v = ""]) => `<input name="${k}" placeholder="${p}" value="${esc(v)}">`).join("")}<button class="wide" id="save">${label}</button></div>`;
const btn = (label, path, body, method = "POST") => `<button data-do='${esc(JSON.stringify([path, body, method]))}'>${label}</button>`;

export default async function admin({ el, go }) {
  el.innerHTML = `<button class="wide" id="back">Back</button><div class="tabs">${TABS.map((t) => `<button data-t="${t}" class="${t === tab ? "sel" : ""}">${t}</button>`).join("")}</div><div id="body"></div>`;
  el.querySelector("#back").onclick = () => go("mine");
  el.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; go("admin"); }));
  const body = el.querySelector("#body"), at = "/admin/" + tab;
  const data = tab === "broadcast" ? null : await api(at);
  const links = tab === "ads" ? await api("/admin/callbacks") : {};
  const rows = {
    overview: () => `<div class="grid">${Object.entries(data).map(([k, v]) => `<div class="card"><b>${num(v)}</b><small>${k}</small></div>`).join("")}</div>`,
    users: () => `<div class="card"><small>Tap a user to fill the form. Amounts are added; use a minus to remove.</small></div>` + form([["id", "User ID"], ["energy", "ENERGY to add"], ["gh", "PC to add"], ["banned", "Ban: yes or no"]], "Update user")
      + data.map((u) => card(esc(u.username || u.name), `${u.id} · ${num(u.energy)} ENERGY · ${num(u.gh)} PC${u.banned ? " · banned" : ""}`, `<button data-u="${u.id}">Pick</button>`)).join(""),
    tasks: () => form([["title", "Task name"], ["url", "https://t.me/…"], ["max_clicks", "Users needed (minimum 50)", 50], ["reward_not_per_user", "NOTCOIN reward per user"]], "Add task")
      + data.filter((t) => t.active).map((t) => card(esc(t.title), `${t.clicks} clicks`, btn("Remove", `${at}/${t.id}`, null, "DELETE"))).join(""),
    orders: () => data.map((o) => card(`#${o.id} · ${o.amount} GRAM`, `${o.user_id} · ${o.clicks} clicks · ${o.status}`)).join(""),
    payouts: () => `<div class="card"><small>Check your wallet history before acting. Mark paid only if it was sent; Refund only if it was not.</small></div>`
      + data.map((w) => card(`${w.amount} NOT · ${w.status}`, esc(`${w.user_id} · ${w.wallet} ${w.note || ""}`), btn("Paid", `${at}/${w.id}`, { paid: true }) + btn("Refund", `${at}/${w.id}`, { paid: false }))).join(""),
    channels: () => form([["chat", "@channelname (make the bot an admin)"]], "Add channel") + data.map((c) => card(esc(c.chat), "Required", btn("Remove", `${at}/${c.id}`, null, "DELETE"))).join(""),
    ads: () => Object.entries(links).map(([n, u]) => `<div class="card"><small>${n} reward link (keep private)</small><input readonly value="${esc(u)}"></div>`).join("") + form([["name", "Network name"], ["script", "Script link (new networks)"], ["placement", "Zone or block ID"]], "Save network")
      + data.filter((a) => a.active).map((a) => card(esc(a.name), esc(a.placement || "No ID yet"), btn("Off", `${at}/${a.id}`, null, "DELETE"))).join(""),
    settings: () => `<div class="card"><small>PTExchange key: ${data.ptx_key_saved ? "saved. Leave empty to keep it." : "not set"}. Payouts: 1 = automatic, 0 = manual.</small>
      ${Object.entries(data).filter(([k]) => k !== "ptx_key_saved").map(([k, v]) => `<small>${k.replace(/_/g, " ").replace(/\bgh\b/, "PC")}</small>${k === "start_message" ? `<textarea name="${k}" rows="5">${esc(v)}</textarea>` : `<input name="${k}" type="${k === "ptx_key" ? "password" : "text"}" autocomplete="off" value="${esc(v)}">`}`).join("")}<button class="wide" id="save">Save</button></div>`,
    broadcast: () => `<div class="card"><textarea name="text" rows="6" placeholder="Message to all users"></textarea><button class="wide" id="save">Send</button></div>`
  };
  body.innerHTML = rows[tab]() || `<div class="card">Nothing here yet.</div>`;
  const run = async (path, payload, method) => {
    if (!(await confirmBox("Are you sure?"))) return;
    try { await api(path, payload, method); notify("Done"); go("admin"); } catch (e) { fail(e); }
  };
  body.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => run(...JSON.parse(b.dataset.do))));
  body.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { body.querySelector("[name=id]").value = b.dataset.u; window.scrollTo(0, 0); }));
  const save = body.querySelector("#save");
  if (save) save.onclick = () => {
    const v = Object.fromEntries([...body.querySelectorAll("[name]")].map((i) => [i.name, i.value.trim()]));
    if (tab !== "users") return run(at, v);
    run(`${at}/${Number(v.id)}`, { energy: v.energy, gh: v.gh, banned: v.banned === "yes" ? true : v.banned === "no" ? false : undefined });
  };
}
