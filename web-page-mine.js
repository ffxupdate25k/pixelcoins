import { esc, num } from "./web-utils.js";
import { icon } from "./web-icons.js";
import { tg, notify } from "./web-telegram.js";
export default function mine({ el, me, go }) {
  const link = `https://t.me/${me.bot}?startapp=ref_${me.id}`;
  const reward = Number(me.referralReward || me.settings.ref_reward_not || 100);
  el.innerHTML = `<div class="row home-top"><div class="who">${tg.initDataUnsafe.user.photo_url?`<img class="avatar" src="${esc(tg.initDataUnsafe.user.photo_url)}" alt="">`:`<span class="avatar">${esc((me.name||'?').slice(0,1).toUpperCase())}</span>`}<div><small>WELCOME TO NOTCOIN REWARDS</small><b>${esc(me.name)}</b></div></div>${me.isAdmin ? '<button id="admin">Admin</button>' : ''}</div>
    <section class="not-hero"><div class="notcoin-emblem" aria-label="NOT token"><span>N</span></div><small>YOUR NOTCOIN BALANCE</small><strong>${Number(me.notBalance||0).toFixed(4)} <em>NOT</em></strong><p>Invite friends. Watch ads. Complete tasks. Earn NOT.</p><button id="wallet" class="not-primary">Open wallet ${icon('arrow-right',18)}</button></section>
    <div class="grid not-stats"><div class="card"><small>REFERRALS</small><b>${num(me.friends)}</b><span>Friends joined</span></div><div class="card"><small>REFERRAL EARNINGS</small><b>${num(me.earned)}</b><span>NOT earned</span></div><div class="card"><small>AD REWARD</small><b>+${num(me.settings.ad_reward_not||5)}</b><span>NOT per ad</span></div></div>
    <section class="card invite-card"><div><small>INVITE & EARN</small><h2>Earn ${num(reward)} NOT for every friend</h2><p>Your friend joins through your personal link. Your reward is credited once.</p></div><div class="invite-link"><input readonly value="${link}"><button id="copy">Copy</button></div><button class="wide not-primary" id="share">Invite friends ${icon('arrow-right',18)}</button></section>
    <div class="home-actions"><button data-go="ads">${icon('play',20)} Watch ads <b>+${num(me.settings.ad_reward_not||5)} NOT</b></button><button data-go="tasks">${icon('check-circle',20)} Complete tasks <b>Earn NOT</b></button></div>`;
  el.querySelector('#admin')?.addEventListener('click',()=>go('admin'));
  el.querySelector('#wallet').onclick=()=>go('cash');
  el.querySelector('#share').onclick=()=>tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(`Join me and earn NOT rewards!`)}`);
  el.querySelector('#copy').onclick=()=>navigator.clipboard.writeText(link).then(()=>notify('Referral link copied'),()=>notify('Press and hold the link to copy.'));
  el.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
}
