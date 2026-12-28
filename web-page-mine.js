import { api } from "./web-api.js";
import { num, act, clock } from "./web-utils.js";
import { icon } from "./web-icons.js";
import chart from "./web-page-chart.js";
export default function mine({ el, me, go, every, reload }) {
  el.innerHTML = `<div class="row"><div><b>Pixel Coins</b><small>Mine ENERGY, power it up</small></div><b>${icon("energy",24)} ${num(me.energy)}</b></div>
    ${me.isAdmin ? `<button class="wide" id="admin">${icon('friends',22)} Admin panel</button>` : ''}
    <div class="hero"><b>Your rig is live</b><br>Invite a friend and power up</div>
    <p>My look: ${['Sky','Night','Gold'].map(l=>`<a data-l="${l}">${l}</a>`).join(' · ')}</p>
    <div class="card mining-hero"><div class="miner-scene"><div class="orbit-coin c1">P</div><div class="orbit-coin c2">P</div><div class="miner-bot"><div class="bot-head"><i></i><i></i></div><div class="bot-body"></div><div class="pickaxe"></div></div><div class="coin-pile">◈ ◈ ◈</div></div><div class="mining-balance"><b class="big">${num(me.gh)}</b><strong>Pixel Coins</strong><small>Earn ${num(me.perDay)} ENERGY per day</small></div></div>
    <div class="card"><div class="row"><div><b>Mining in progress</b><small id="time"></small></div><span class="designed-icon mini">${icon('gh',28)}</span></div><div class="mine-progress"><i></i></div></div>
    <div class="card row"><b>Daily bonus +${num(me.settings.daily_bonus)} ENERGY</b><button id="bonus" ${me.bonusUsed?'disabled':''}>Collect</button></div>
    <div class="grid">${[['gh',me.gh,'Pixel Coins'],['energy',me.energy,'ENERGY'],['friends',me.friends,'Friends']].map(([i,v,t])=>`<div class="card">${icon(i)}<br><b>${num(v)}</b><small>${t}</small></div>`).join('')}</div>
    <button class="wide shop-feature" id="shop">${icon('shop',26)} <span><b>PIXEL COINS SHOP</b><small>Upgrade your mining rig · Earn more ENERGY</small></span><strong>OPEN SHOP →</strong></button><div id="chart"></div>`;
  const $=s=>el.querySelector(s);
  if(me.settings?.dashboard_popup_message) { const pop=document.createElement('div'); pop.className='promo-overlay'; pop.innerHTML=`<div class="promo-modal card"><button class="promo-close">×</button><div class="promo-mark">✦</div><h3>Announcement</h3><p>${String(me.settings.dashboard_popup_message).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</p><button class="wide promo-ok">Continue</button></div>`; document.body.append(pop); const close=()=>pop.remove(); pop.querySelector('.promo-close').onclick=close; pop.querySelector('.promo-ok').onclick=close; }
  // Optional Monetag on-entry popup; only runs when the admin has configured an active zone.
  api('/ads').then(list=>{const a=list.find(x=>x.key==='monetag' && x.placement); if(!a)return; const src='https://libtl.com/sdk.js'; if(!document.querySelector(`script[data-pc-monetag=\"${a.placement}\"]`)){const sc=document.createElement('script');sc.src=src;sc.dataset.zone=a.placement;sc.dataset.sdk='show_'+a.placement;sc.dataset.pcMonetag=a.placement;sc.onload=()=>{try{window['show_'+a.placement]?.({ymid:String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id||'')});}catch(e){}};document.head.append(sc);}else{try{window['show_'+a.placement]?.({ymid:String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id||'')});}catch(e){}}}).catch(()=>{});
  if(me.isAdmin) $('#admin').onclick=()=>go('admin'); $('#shop').onclick=()=>go('shop');
  el.querySelectorAll('[data-l]').forEach(a=>a.onclick=()=>{document.body.dataset.look=a.dataset.l;try{localStorage.setItem('nm_look',a.dataset.l)}catch(e){}});
  act($('#bonus'),()=>api('/bonus',{}),reload);
  // Smooth claim button state: mining accrues automatically and is claimed every four hours.
  const claim=document.createElement('button'); claim.id='claim'; claim.className='wide'; claim.textContent='Claim ENERGY'; $('.card').insertAdjacentElement('afterend',claim);
  act(claim,()=>api('/claim',{}),reload);
  every(()=>{const left=me.nextClaim-Date.now();$('#time').textContent=left>0?'Next claim in '+clock(left):'Ready to claim';claim.disabled=left>0;},1000);
  chart($('#chart'),me.rate,every);
}
