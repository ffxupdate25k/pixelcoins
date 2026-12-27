import { api } from "./web-api.js";
// Draws real NOT/USDT candles from the server. Shows nothing invented if the feed is down.
export default function chart(el, rate, every) {
  let interval = "15m";
  el.className = "card chart";
  every(async () => {
    let rows = [];
    try { rows = await api("/chart?i=" + interval); } catch (e) {}
    if (!el.isConnected) return;
    const high = Math.max(...rows.map((r) => r[1])), low = Math.min(...rows.map((r) => r[2]));
    const y = (v) => 10 + ((high - v) / (high - low || 1)) * 180, maxVol = Math.max(...rows.map((r) => r[4]), 1);
    const bars = rows.map(([o, h, l, c, v], i) => { const x = i * 10 + 2, col = c >= o ? "#22c98a" : "#f0556a";
      return `<path d="M${x + 3} ${y(h)}V${y(l)}" stroke="${col}"/><rect x="${x}" y="${y(Math.max(o, c))}" width="7" height="${Math.max(2, Math.abs(y(o) - y(c)))}" fill="${col}"/><rect x="${x}" y="${250 - (v / maxVol) * 45}" width="7" height="${(v / maxVol) * 45}" fill="${col}" opacity=".5"/>`; }).join("");
    el.innerHTML = `<div class="row"><b>NOTCOIN / USDT</b><span>${rows.length ? "🟢 Live" : "Feed unavailable"}</span></div>
      <div class="row"><b class="big">${rate ? "$" + rate.price.toFixed(6) : "–"}</b><b>${rate ? (rate.change >= 0 ? "▲ " : "▼ ") + Math.abs(rate.change).toFixed(1) + "%" : ""}</b></div>
      ${rows.length ? `<small>High ${high.toFixed(6)} · Low ${low.toFixed(6)}</small><svg viewBox="0 0 342 252">${bars}</svg>` : ""}
      <div class="row">${["1m", "15m", "1h", "4h", "1d"].map((t) => `<button data-i="${t}">${t === interval ? "● " : ""}${t}</button>`).join("")}</div>
      <p>${rate ? rate.perNot + " ENERGY = 1 NOTCOIN" : "Rate paused"}</p>`;
    el.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => { interval = b.dataset.i; b.textContent = "…"; }));
  }, 5000);
}
