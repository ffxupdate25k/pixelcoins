import { openTelegramLink, notify } from "./web-telegram.js";
import { icon } from "./web-icons.js";
import { num } from "./web-utils.js";
export default function friends({ el, me }) {
  const link = `https://t.me/${me.bot}?startapp=ref_${me.id}`, half = num(me.settings.ref_half);
  const full = me.settings.ref_half * 2;
  el.innerHTML = `<div class="card"><small>● INVITE &amp; EARN</small><h2>Share the bot: every friend is a mining bonus</h2>
    <div class="invite-hero">${icon("gh",54)}<b class="big">+${num(full)}</b><b>PC</b><p>for every friend who joins and does 5 tasks</p><span class="pill">= +${num(full*.003)} ENERGY every day</span></div>
    <button class="wide" id="share">🚀 Share and earn</button><div class="copy-row"><input readonly value="${link}"><button id="copy">Copy</button></div></div>
    <div class="two"><div class="card center">${icon("friends")}<b class="big">${num(me.friends)}</b><small>friends</small></div><div class="card center">${icon("gh")}<b class="big">${num(me.earned)}</b><small>PC earned</small></div></div>
    <p class="center">You get ${half} PC when a friend joins our channels and opens the app and ${half} PC more after they complete 5 tasks.</p>`;
  el.querySelector("#share").onclick = () => openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(link));
  el.querySelector("#copy").onclick = () => navigator.clipboard.writeText(link).then(() => notify("Link copied"), () => notify("Press and hold the link to copy."));
}
