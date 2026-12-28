import { api } from "./web-api.js";
import { num, card, act, esc, fail } from "./web-utils.js";
import { notify } from "./web-telegram.js";
import chart from "./web-page-chart.js";
import { icon } from "./web-icons.js";
const LABEL = { queued: "Queued", sending: "Sending", review: "Being checked", paid: "Paid", rejected: "Refunded" };
export default async function cash({ el, me, every, reload }) {
  const list = await api("/withdrawals"), s = me.settings;
  el.innerHTML = `<div class="row cash-head"><b>Cash wallet</b><a class="developer-credit" href="${esc(s.developer_link||'#')}" target="_blank" rel="noopener">Developed By <b>Vandal Tech</b><span class="verified-mark">✓</span></a></div><div class="card cash-hero"><b>${icon('notcoin',26)} NOTCOIN wallet</b><small>Available balance</small><strong class="big">${Number(me.notBalance||0).toFixed(6)} NOT</strong></div>
    <div class="card"><div class="row"><b>${icon('energy',22)} Convert ENERGY to ${icon('notcoin',22)} NOTCOIN</b><span class="designed-icon mini">${cashIcon('swap')}</span></div><small>Fixed conversion rate · 100 ENERGY = 30 NOTCOIN</small><input id="energy" type="number" min="0" step="0.01" placeholder="ENERGY amount"><div class="price-preview"><small>Estimated NOTCOIN received</small><b id="estimate">— NOT</b><small id="live-rate">${me.rate ? `Live · ${me.rate.source || 'Market feed'}` : 'Connecting to live market…'}</small></div><button class="wide" id="convert">Convert to NOTCOIN</button></div>
    <div class="card"><b>Withdraw NOTCOIN</b><small>${Number(s.withdrawals_open)===1?'Withdrawals are open':'Withdrawals are currently closed'} · Minimum ${s.min_withdraw} NOT · Maximum ${s.max_withdraw} NOT · Fee ${s.fee*100}%</small><input id="amt" type="number" inputmode="decimal" value="${s.min_withdraw}"><input id="wallet" placeholder="UQ… / EQ…"><div class="swipe ${Number(s.withdrawals_open)!==1?'off':''}" id="send"><i>➜</i><span>Swipe to withdraw</span></div></div>
    <div class="section-title">Recent withdrawals</div>${list.map(w=>`<button class="card history-row" data-history="${esc(JSON.stringify(w))}"><span><b>${Number(w.amount).toFixed(6)} NOT</b><small>${new Date(w.created_at).toLocaleString()}</small></span><b>${LABEL[w.status]||esc(w.status)}　›</b></button>`).join('') || '<div class="card">No withdrawals yet.</div>'}<div id="chart"></div>`;
  el.querySelectorAll('[data-history]').forEach(b=>b.onclick=()=>{const w=JSON.parse(b.dataset.history);notify(`Withdrawal #${w.id||'—'}\nAmount: ${Number(w.amount).toFixed(6)} NOT\nStatus: ${LABEL[w.status]||w.status}\nDate: ${new Date(w.created_at).toLocaleString()}`);});
  let currentRate = me.rate;
  const amount=el.querySelector('#energy'), estimate=el.querySelector('#estimate');
  const refreshRate=async()=>{try{const r=await api('/rate');currentRate=r.rate;if(el.isConnected)el.querySelector('#live-rate').textContent=currentRate?`Fixed rate · ${Number(currentRate.notPerEnergy||0.30)*100} NOTCOIN per 100 ENERGY`:'Conversion rate unavailable';calc();}catch(e){}};
  const calc=()=>{const n=Number(amount.value||0);estimate.textContent=currentRate&&n>0?(n/currentRate.perNot).toFixed(6)+' NOT':'— NOT';};
  amount.oninput=calc; refreshRate(); every(refreshRate,30000);
  act(el.querySelector('#convert'),()=>api('/convert',{amount:amount.value}),()=>{notify('ENERGY converted to NOTCOIN.');reload();});
  const bar=el.querySelector('#send'), knob=bar.querySelector('i'); let start=null, dx=0, busy=false;
  knob.onpointerdown=e=>{if(busy)return;start=e.clientX;dx=0;knob.setPointerCapture(e.pointerId);};
  knob.onpointermove=e=>{if(start===null)return;dx=Math.max(0,Math.min(e.clientX-start,bar.clientWidth-60));knob.style.transform=`translateX(${dx}px)`;};
  knob.onpointercancel=()=>{start=null;knob.style.transform='';};
  knob.onpointerup=async()=>{if(start===null)return;start=null;if(dx<(bar.clientWidth-60)*.9){knob.style.transform='';return;}busy=true;try{await api('/withdraw',{amount:el.querySelector('#amt').value,wallet:el.querySelector('#wallet').value.trim()});notify('NOTCOIN withdrawal queued.');reload();}catch(e){fail(e);knob.style.transform='';busy=false;}};
  chart(el.querySelector('#chart'),me.rate,every);
}
function cashIcon(n){return `<svg viewBox="0 0 32 32"><defs><linearGradient id="cashg" x2="0" y2="1"><stop stop-color="#cdfbdf"/><stop offset="1" stop-color="#17cc5f"/></linearGradient></defs><rect x="1" y="1" width="30" height="30" rx="10" fill="url(#cashg)"/><path d="M7 16h17m-6-6 6 6-6 6" stroke="white" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
