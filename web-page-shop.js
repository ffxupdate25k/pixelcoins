import { api } from "./web-api.js";
import { num, act } from "./web-utils.js";
import { icon } from "./web-icons.js";
export default function shop({ el, me, reload, go }) {
  const packs = me.packs || [];
  const art = (n) => `<div class="product-art art-${n}"><div class="product-glow"></div><div class="product-crystal">${n===0?'✦':n===1?'⬡':'◆'}</div><span>PC</span></div>`;
  el.innerHTML = `<div class="shop-top"><div><small>PIXEL COINS MARKETPLACE</small><h2>Upgrade your rig</h2><p>Get more power and grow your daily ENERGY yield.</p></div><div class="shop-balance">${icon('energy',24)}<b>${num(me.energy)}</b><small>ENERGY</small></div></div>
    <div class="shop-promo"><div><b>Power up your mining</b><small>Every upgrade increases your daily yield.</small></div><div class="shop-orb">⚡</div></div>
    <div class="section-title">Mining upgrades <small>Choose your power level</small></div>
    <div class="shop-products">${packs.map((p,i)=>`<article class="product-card">${art(i)}<div class="product-info"><span class="product-tag">${i===0?'STARTER':i===1?'BOOST':'PRO RIG'}</span><h3>${num(p.gh)} Pixel Coins</h3><p>+${num(p.gh*.003)} ENERGY per day</p><div class="product-actions"><button data-buy="${i}">${num(p.cost)} ENERGY</button><button class="watch-unlock" data-watch="${i}">Watch ads to unlock</button><small>Unlock option from 250 completed ads</small></div></div></article>`).join('')}</div>
    <div class="card shop-note"><b>How upgrades work</b><p>Purchase with ENERGY or build up your ad progress to unlock eligible starter products. Your mining rig grows as your total Pixel Coins increase.</p></div>
    <button class="wide soft-btn" id="back-mine">← Back to mining</button>`;
  el.querySelectorAll('[data-buy]').forEach(b=>act(b,()=>api('/buy',{pack:Number(b.dataset.buy)}),reload));
  el.querySelectorAll('[data-watch]').forEach(b=>b.onclick=()=>go('ads'));
  el.querySelector('#back-mine').onclick=()=>go('mine');
}
