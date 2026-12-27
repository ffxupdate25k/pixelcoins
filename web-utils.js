import { notify, haptic } from "./web-telegram.js";
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
export const num = (n) => Number(n).toLocaleString("en", { maximumFractionDigits: 2 });
export const card = (title, sub, button = "") => `<div class="card row"><div><b>${title}</b><small>${sub}</small></div>${button}</div>`;
export const clock = (ms) => [ms / 36e5, ms / 6e4 % 60, ms / 1e3 % 60].map((x) => String(Math.floor(Math.max(0, x))).padStart(2, "0")).join(":");
export function fail(e) { if (e.gate) return location.reload(); haptic("error"); notify(e.message || "Something went wrong."); }
// Runs a server action once, then redraws the page.
export const act = (button, fn, after) => { button.onclick = async () => { button.disabled = true; try { await fn(); haptic("success"); await after(); } catch (e) { fail(e); button.disabled = false; } }; };
