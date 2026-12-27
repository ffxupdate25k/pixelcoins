import { api } from "./web-api.js";
import { esc, num, card, fail } from "./web-utils.js";
import { notify, confirmBox } from "./web-telegram.js";
const TABS = ["overview", "users", "tasks", "submissions", "orders", "payouts", "channels", "ads", "settings", "broadcast"];
let tab = "overview";
const form = (fields, label) => `<div class="card">${fields.map(([k, p, v = ""]) => `<input name="${k}" placeholder="${p}" value="${esc(v)}">`).join("")}<button class="wide" id="save">${label}</button></div>`;
const btn = (label, path, body, method = "POST") => `<button data-do='${esc(JSON.stringify([path, body, method]))}'>${label}</button>`;

export default async function admin({ el, go }) {
  el.innerHTML = `<div class="admin-head"><div><small>PIXEL COINS CONTROL CENTER</small><h2>Admin dashboard</h2></div><button id="back">← App</button></div><div class="tabs admin-tabs">${TABS.map((t) => `<button data-t="${t}" class="${t === tab ? "sel" : ""}">${t}</button>`).join("")}</div><div id="body"></div>`;
  el.querySelector("#back").onclick = () => go("mine");
  el.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; go("admin"); }));
  const body = el.querySelector("#body"), at = "/admin/" + tab;
  const data = tab === "broadcast" ? null : await api(at);
  const links = tab === "ads" ? await api("/admin/callbacks") : {};
  const rows = {
    overview: () => `<div class="grid">${Object.entries(data).map(([k, v]) => `<div class="card"><b>${num(v)}</b><small>${k}</small></div>`).join("")}</div>`,
    users: () => `<div class="card"><b>Find a user</b><input id="user-search" placeholder="Search by Telegram ID, name or username"><small>Search the complete user database. Select a result to edit balances.</small></div><div id="user-results">${data.map(userCard).join("")}</div>` + form([["id", "User ID"], ["energy", "ENERGY to add / remove"], ["gh", "Pixel Coins to add / remove"], ["not_balance", "NOTCOIN to add / remove"], ["banned", "Ban: yes or no"]], "Save user changes"),
    tasks: () => form([["title", "Task name"], ["url", "https://t.me/…"], ["gh", "PC reward", 1]], "Add task")
      + data.filter((t) => t.active).map((t) => card(esc(t.title), `${t.clicks} clicks`, btn("Remove", `${at}/${t.id}`, null, "DELETE"))).join(""),
    submissions: () => data.map(s => card(esc(s.title), `User ${s.user_id} · Task #${s.task_id} · ${new Date(s.created_at).toLocaleString()}${s.screenshot_data ? " · Screenshot attached" : ""}`, (s.screenshot_data ? `<img class="submission-shot" src="${s.screenshot_data}" alt="Task screenshot">` : "") + btn("Approve", `${at}/${s.id}`, {approved:true}) + btn("Reject", `${at}/${s.id}`, {approved:false}))).join(""),
    orders: () => data.map((o) => card(`#${o.id} · ${o.amount} GRAM`, `${o.user_id} · ${o.clicks} clicks · ${o.status}`)).join(""),
    payouts: () => `<div class="card"><small>Check your wallet history before acting. Mark paid only if it was sent; Refund only if it was not.</small></div>`
      + data.map((w) => card(`${w.amount} NOT · ${w.status}`, esc(`${w.user_id} · ${w.wallet} ${w.note || ""}`), btn("Paid", `${at}/${w.id}`, { paid: true }) + btn("Refund", `${at}/${w.id}`, { paid: false }))).join(""),
    channels: () => form([["chat", "@channelname (make the bot an admin)"]], "Add channel") + data.map((c) => card(esc(c.chat), "Required", btn("Remove", `${at}/${c.id}`, null, "DELETE"))).join(""),
    ads: () => Object.entries(links).map(([n, u]) => `<div class="card"><small>${n} reward link (keep private)</small><input readonly value="${esc(u)}"></div>`).join("") + form([["name", "Network name"], ["script", "Script link (new networks)"], ["placement", "Zone or block ID"]], "Save network")
      + data.filter((a) => a.active).map((a) => card(esc(a.name), esc(a.placement || "No ID yet"), btn("Off", `${at}/${a.id}`, null, "DELETE"))).join(""),
    settings: () => `<div class="card"><small>PTExchange key: ${data.ptx_key_saved ? "saved. Leave empty to keep it." : "not set"}. Payouts: 1 = automatic, 0 = manual.</small>
      ${Object.entries(data).filter(([k]) => k !== "ptx_key_saved").map(([k, v]) => k === "welcome_message" ? `<small>Welcome message sent on every /start</small><textarea name="${k}" rows="4">${esc(v)}</textarea>` : `<small>${k.replace(/_/g, " ").replace(/\bgh\b/, "PC")}</small><input name="${k}" type="${k === "ptx_key" ? "password" : "text"}" autocomplete="off" value="${esc(v)}">`).join("")}<button class="wide" id="save">Save</button></div>`,
    broadcast: () => `<div class="card"><textarea name="text" rows="6" placeholder="Message to all users"></textarea><button class="wide" id="save">Send</button></div>`
  };
  body.innerHTML = rows[tab]() || `<div class="card">Nothing here yet.</div>`;
  const run = async (path, payload, method) => {
    if (!(await confirmBox("Are you sure?"))) return;
    try { await api(path, payload, method); notify("Done"); go("admin"); } catch (e) { fail(e); }
  };
  body.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => run(...JSON.parse(b.dataset.do))));
  const pickUsers = () => body.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { body.querySelector("[name=id]").value = b.dataset.u; window.scrollTo(0, 0); }));
  pickUsers();
  const search = body.querySelector("#user-search");
  if (search) { let timer; search.oninput = () => { clearTimeout(timer); timer=setTimeout(async()=>{ try { const found=await api("/admin/users?q="+encodeURIComponent(search.value)); body.querySelector("#user-results").innerHTML=found.map(userCard).join("") || '<div class="card">No users found.</div>'; pickUsers(); } catch(e){fail(e);} },250); }; }
  const save = body.querySelector("#save");
  if (save) save.onclick = () => {
    const v = Object.fromEntries([...body.querySelectorAll("[name]")].map((i) => [i.name, i.value.trim()]));
    if (tab !== "users") return run(at, v);
    run(`${at}/${Number(v.id)}`, { energy: v.energy, gh: v.gh, not_balance: v.not_balance, banned: v.banned === "yes" ? true : v.banned === "no" ? false : undefined });
  };
}

function userCard(u) { return card(esc(u.username ? '@'+u.username : u.name || 'Telegram user'), `ID ${u.id} · ${num(u.energy)} ENERGY · ${num(u.gh)} PC · ${Number(u.not_balance||0).toFixed(6)} NOTCOIN${u.banned ? ' · BANNED' : ''}`, `<button data-u="${u.id}">Manage</button>`); }
