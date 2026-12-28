import { esc } from "./web-utils.js";
import { api } from "./web-api.js";
import { num, act, clock } from "./web-utils.js";
import { icon } from "./web-icons.js";
import { show } from "./web-page-ads.js";
import { tg, notify } from "./web-telegram.js";
import { fail } from "./web-utils.js";
import chart from "./web-page-chart.js";
export default function mine({ el, me, go, every, reload }) {
  el.innerHTML = `<div class="row"><div class="who">${tg.initDataUnsafe.user.photo_url?`<img class="avatar" src="${esc(tg.initDataUnsafe.user.photo_url)}" alt="">`:`<span class="avatar">${esc((me.name||'?').slice(0,1).toUpperCase())}</span>`}<div><small>Good ${['morning','afternoon','evening'][new Date().getHours()<12?0:new Date().getHours()<17?1:2]}</small><b>Hello, ${esc(me.name)}</b></div></div><span class="pill">${icon("energy",22)} ${num(me.energy)}</span></div>
    ${me.isAdmin ? '<button class="wide" id="admin">Admin panel</button>' : ''}
    <div class="card center mine-card"><div class="hero-ring"><b class="big">${num(me.energy)}</b><small>ENERGY</small></div><span class="pill">${num(me.perDay)} ENERGY / day</span><small>≈ ${(me.energy*(Number(me.settings.energy_to_not_rate)||0.3)).toFixed(3)} NOTCOIN in your ENERGY</small></div>
    <div class="card row"><div><b>● MINING</b><small id="time"></small></div>${icon("gh",30)}</div>
    <button class="wide" id="bonus" ${me.bonusUsed?'disabled':''}>${me.bonusUsed?'Daily bonus collected':'▶ Watch an ad · +'+num(me.settings.daily_bonus)+' PC daily bonus'}</button>
    <div class="grid">${[['gh',me.gh,'Power (PC)'],['energy',me.energy,'ENERGY'],['friends',me.friends,'Friends']].map(([i,v,t])=>`<div class="card">${icon(i)}<br><b>${num(v)}</b><small>${t}</small></div>`).join('')}</div>
    <div class="card"><b>● BOOST POWER</b><small>Get more PC to mine faster</small><button class="wide gold" id="shop">🚀 Open shop</button></div><div id="chart"></div>`;
  const $=s=>el.querySelector(s);
  if(me.settings?.dashboard_popup_message) { const pop=document.createElement('div'); pop.className='promo-overlay'; pop.innerHTML=`<div class="promo-modal card"><button class="promo-close">×</button><div class="promo-mark">✦</div><h3>Announcement</h3><p>${String(me.settings.dashboard_popup_message).replace(/\{\d+\}/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</p><button class="wide promo-ok">Continue</button></div>`; document.body.append(pop); const close=()=>pop.remove(); pop.querySelector('.promo-close').onclick=close; pop.querySelector('.promo-ok').onclick=close; }
  // Optional Monetag on-entry popup; only runs when the admin has configured an active zone.
  api('/ads').then(list=>{const a=list.find(x=>x.key==='monetag' && x.placement); if(!a)return; const src='https://libtl.com/sdk.js'; if(!document.querySelector(`script[data-pc-monetag=\"${a.placement}\"]`)){const sc=document.createElement('script');sc.src=src;sc.dataset.zone=a.placement;sc.dataset.sdk='show_'+a.placement;sc.dataset.pcMonetag=a.placement;sc.onload=()=>{try{window['show_'+a.placement]?.({ymid:String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id||'')});}catch(e){}};document.head.append(sc);}else{try{window['show_'+a.placement]?.({ymid:String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id||'')});}catch(e){}}}).catch(()=>{});
  if(me.isAdmin) $('#admin').onclick=()=>go('admin'); $('#shop').onclick=()=>go('shop');
  $('#bonus').onclick=async()=>{const b=$('#bonus');b.disabled=true;try{const list=(await api('/ads')).filter(x=>x.placement);if(!list.length)throw new Error('No ad is available yet.');await api('/bonus',{});await show(list[0],tg.initDataUnsafe.user.id);notify('Ad finished. Your bonus arrives once the network confirms it.');setTimeout(reload,4000);}catch(e){fail(new Error(e?.message||'The ad was not completed.'));b.disabled=false;}};
  // Smooth claim button state: mining accrues automatically and is claimed every four hours.
  const claim=document.createElement('button'); claim.id='claim'; claim.className='wide'; claim.textContent='Claim ENERGY'; $('.card').insertAdjacentElement('afterend',claim);
  act(claim,()=>api('/claim',{}),reload);
  every(()=>{const left=me.nextClaim-Date.now();$('#time').textContent=left>0?'Next claim in '+clock(left):'Ready to claim';claim.disabled=left>0;},1000);
  chart($('#chart'),me.rate,every);
}
