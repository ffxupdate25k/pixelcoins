import { tg, isTelegram, initTelegram, askWriteAccess } from "./web-telegram.js";
import { api } from "./web-api.js";
import { fail } from "./web-utils.js";
import { icon } from "./web-icons.js";
import gate from "./web-page-gate.js";
import mine from "./web-page-mine.js";
import friends from "./web-page-friends.js";
import ads, { startPopups } from "./web-page-ads.js";
import tasks from "./web-page-tasks.js";
import cash from "./web-page-cash.js";
import admin from "./web-page-admin.js";

const routes = { mine, friends, ads, tasks, cash, admin };
const app = document.getElementById("app"), nav = document.getElementById("nav");
let timers = [], turn = 0, loaderDelay = null;
const loader = document.createElement("div"); loader.id = "page-loader"; loader.innerHTML = `<div class="teleport-loader"><img src="https://cdn.jsdelivr.net/gh/simplr-sh/coin-logos/images/notcoin/standard.png" alt=""></div><b>Loading</b>`; document.body.append(loader);
function showLoader(on) { loader.classList.toggle("show", !!on); }
const every = (fn, ms) => { timers.push(setInterval(fn, ms)); fn(); };
try { document.body.dataset.look = "Sky"; } catch (e) {}

const born = Date.now();
const hideSplash = () => setTimeout(() => document.getElementById("splash")?.remove(), Math.max(0, 2450 - (Date.now() - born)));
async function go(name) {
  clearTimeout(loaderDelay);
  showLoader(false);
  const mineTurn = ++turn;
  if (!document.getElementById("splash")) loaderDelay = setTimeout(() => { if (mineTurn === turn) showLoader(true); }, 140);
  timers.forEach(clearInterval); timers = [];
  nav.innerHTML = ["mine", "friends", "ads", "tasks", "cash"].map((k) => `<button data-p="${k}" class="${k === name ? "sel" : ""}">${icon(k)}<br>${({mine:"Home",friends:"Invite",ads:"Ads",tasks:"Tasks",cash:"Wallet"})[k]}</button>`).join("");
  nav.querySelectorAll("button").forEach((b) => (b.onclick = () => go(b.dataset.p)));
  try {
    const me = name === "admin" ? null : await api("/me");
    if (mineTurn !== turn) return;
    const el = document.createElement("div");
    app.replaceChildren(el);
    nav.hidden = false;
    await routes[name]({ el, me, go, every, reload: () => go(name) });
  } catch (e) { fail(e); } finally { hideSplash(); if (mineTurn === turn) { clearTimeout(loaderDelay); showLoader(false); } }
}

async function enter() {
  try {
    const g = await api("/gate");
    if (!g.passed) { hideSplash(); return gate(app, g, enter); }
    startPopups();
    go("mine");
  } catch (e) { hideSplash(); fail(e); }
}

if (!isTelegram()) { document.getElementById("blocked").hidden = false; document.getElementById("splash").remove(); }
else { initTelegram(); askWriteAccess(() => api("/welcome", {}).catch(() => {})); enter(); }
