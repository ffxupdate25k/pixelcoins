import { openTelegramLink, notify } from "./web-telegram.js";
import { num } from "./web-utils.js";
export default function friends({ el, me }) {
  const link = `https://t.me/${me.bot}?start=ref_${me.id}`, half = num(me.settings.ref_half);
  el.innerHTML = `<div class="card center"><div style="font-size:58px">👥</div><p>Invite and earn</p><b class="big">+${num(me.settings.ref_half * 2)} PC</b>
    <p>${half} PC when your friend starts mining<br>${half} PC when they complete 2 tasks</p>
    <button class="wide" id="share">↗ Share and earn</button><input readonly value="${link}"><button class="wide" id="copy">Copy link</button></div>
    <div class="card center"><div style="font-size:36px">👥</div><b class="big">${num(me.friends)}</b>friends mining</div>
    <div class="card center"><div style="font-size:36px">🎁</div><b>Referral rewards</b><h2>+${num(me.settings.ref_half * 2)} PC</h2><small>per qualified friend</small></div>`;
  el.querySelector("#share").onclick = () => openTelegramLink("https://t.me/share/url?url=" + encodeURIComponent(link));
  el.querySelector("#copy").onclick = () => navigator.clipboard.writeText(link).then(() => notify("Link copied"), () => notify("Press and hold the link to copy."));
}
