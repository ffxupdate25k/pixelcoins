import { openTelegramLink, notify } from "./web-telegram.js";
import { esc, card } from "./web-utils.js";
export default function gate(el, g, onPass) {
  el.innerHTML = `<div class="card center"><h2>One quick step</h2><p>Join to unlock your rig, then tap Verify.</p></div>`
    + g.channels.map((c) => card(esc(c.chat), c.joined ? "Joined" : "Channel", `<button data-c="${esc(c.chat)}">Join</button>`)).join("")
    + `<button class="wide" id="verify">✓ Verify</button>`;
  el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => openTelegramLink("https://t.me/" + b.dataset.c.replace("@", ""))));
  el.querySelector("#verify").onclick = () => { notify("Checking your channels."); onPass(); };
}
