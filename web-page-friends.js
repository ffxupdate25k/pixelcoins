import { openTelegramLink, notify } from "./web-telegram.js";
import { icon } from "./web-icons.js";
import { num } from "./web-utils.js";
export default function friends({ el, me }) {
  const link = `https://t.me/${me.bot}?startapp=ref_${me.id}`;
  const reward = Number(me.referralReward || me.settings.ref_reward_not || 100);
  const code = `NOT${me.id}`;
  el.innerHTML = `<div class="card referral-page"><div class="notcoin-emblem" aria-label="Notcoin NOT token"><img src="https://cdn.jsdelivr.net/gh/simplr-sh/coin-logos/images/notcoin/standard.png" alt="NOT" onerror="this.remove();this.parentElement.textContent='NOT'"></div><small>NOTCOIN REFERRAL PROGRAM</small><h2>Invite friends.<br>Earn ${num(reward)} NOT each.</h2><p>Every new user who joins using your personal link earns you ${num(reward)} NOT. The reward is credited once per referred user.</p><div class="ref-code-box"><small>YOUR REFERRAL CODE</small><div class="copy-row"><input readonly value="${code}"><button id="copy-code">Copy code</button></div></div><div class="ref-total"><b>${num(me.friends)}</b><small>successful referrals</small><b>${num(me.earned)} NOT</b><small>total referral rewards</small></div><div class="copy-row"><input readonly value="${link}"><button id="copy">Copy</button></div><button class="wide not-primary" id="share">${icon('send',18)} Share referral link</button></div>`;
  el.querySelector('#share').onclick=()=>openTelegramLink('https://t.me/share/url?url='+encodeURIComponent(link)+'&text='+encodeURIComponent(`Join me and earn NOT rewards!`));
  el.querySelector('#copy').onclick=()=>navigator.clipboard.writeText(link).then(()=>notify('Link copied'),()=>notify('Press and hold the link to copy.'));
  el.querySelector('#copy-code').onclick=()=>navigator.clipboard.writeText(code).then(()=>notify('Referral code copied'),()=>notify('Your code: '+code));
}
