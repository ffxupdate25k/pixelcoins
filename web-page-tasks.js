import { api } from "./web-api.js";
import { openAny, notify } from "./web-telegram.js";
import { esc, num, card, fail, clock } from "./web-utils.js";
import { icon } from "./web-icons.js";

export default async function tasks(ctx) {
  const { el, me, every, reload } = ctx;
  let view = 'list';
  const render = async () => {
    const { tasks, order } = await api('/tasks');
    if (view === 'create') return createPage();
    el.innerHTML = `<div class="task-hero card"><div class="designed-icon">${coinIcon('check')}</div><div><b>Available Tasks</b><small>Complete actions and earn NOTCOIN rewards.</small></div></div>
      <button class="wide create-task-btn" id="create"><span class="designed-icon mini">${coinIcon('plus')}</span> Create Task</button>
      ${order ? card('Payment waiting', `${num(order.clicks)} users · ${Number(order.amount).toFixed(3)} GRAM`, `<button id="view">Payment</button>`) : ''}
      <div class="section-title">Available tasks <small>Reward is shown per user</small></div>
      ${tasks.length ? tasks.map(t => card(esc(t.title), `${esc(t.description || '')}<br><b class="reward-label">${icon("notcoin",18)} ${Number(t.reward_not || 0).toFixed(6)} NOTCOIN / user</b> · ${num(t.clicks || 0)}/${num(t.max_clicks || 0)} completed`, `<button data-task="${t.id}" data-url="${esc(t.url)}" data-type="${esc(t.task_type || 'autoverify')}" data-seconds="${Number(t.countdown_seconds || 0)}" ${t.done ? 'disabled' : ''}>${t.done ? 'Completed' : 'Start'}</button>`)).join('') : '<div class="card center">No available tasks right now.</div>'}`;
    el.querySelector('#create').onclick = createPage;
    if (order) el.querySelector('#view').onclick = () => payment(ctx, order);
    el.querySelectorAll('[data-task]').forEach(b => b.onclick = () => runTask(b));
  };
  const createPage = () => {
    view = 'create';
    let step = 1;
    const state = { title: '', url: '', description: '', users: String(me.settings?.task_min_users || 50) };
    const draw = () => {
      el.innerHTML = `<div class="row"><button id="back" class="soft-btn">← Back</button><span class="step-pill">STEP ${step} OF 2</span></div>
        <div class="card task-form-card"><div class="designed-icon">${coinIcon('plus')}</div><h2>Create a task</h2><small>Set up your campaign in two quick steps.</small>
        <div class="step-track"><i class="${step===1?'active':''}"></i><i class="${step===2?'active':''}"></i></div>
        ${step===1 ? `<label>Task name</label><input id="title" maxlength="80" placeholder="e.g. Join our Telegram channel" value="${esc(state.title)}"><label>Task link</label><input id="url" placeholder="https://t.me/yourchannel" value="${esc(state.url)}"><p class="hint">Use a public link that users can open.</p><button class="wide" id="next">Continue →</button>` :
        `<label>Task description</label><textarea id="description" rows="3" maxlength="1000" placeholder="Explain what users need to do">${esc(state.description)}</textarea><label>Users needed</label><input id="users" type="number" min="${Number(me.settings?.task_min_users || 50)}" step="1" value="${esc(state.users)}"><div class="hint-panel"><b>Verification is handled automatically.</b><small>Task verification methods are configured by the admin. You only need to provide the task details and number of users.</small></div>
        <div class="price-preview"><small>Payment: 0.003 GRAM per user</small><b id="total">${(Math.max(Number(me.settings?.task_min_users || 50),Number(state.users)||Number(me.settings?.task_min_users || 50))*.003).toFixed(3)} GRAM total</b><small>NOTCOIN reward is calculated live and shown per user.</small></div><button class="wide" id="pay">Continue to payment</button>`}</div>`;
      el.querySelector('#back').onclick = () => step===1 ? (view='list',render()) : (save(),step=1,draw());
      if (step===1) el.querySelector('#next').onclick = () => { save(); if(state.title.trim().length<3) return notify('Enter a task name.'); if(!/^https:\/\//i.test(state.url)) return notify('Enter a valid https link.'); step=2; draw(); };
      else {
        el.querySelector('#users').oninput = e => { state.users=e.target.value; el.querySelector('#total').textContent=(Math.max(0,Number(state.users)||0)*.003).toFixed(3)+' GRAM total'; };
        el.querySelector('#pay').onclick = async () => { save(); const n=Number(state.users); if(!Number.isInteger(n)||n<Number(me.settings?.task_min_users || 50)) return notify('Minimum order is '+Number(me.settings?.task_min_users || 50)+' users.'); const b=el.querySelector('#pay'); b.disabled=true; try { payment(ctx,await api('/order',{title:state.title,url:state.url,description:state.description,users:n,type:'autoverify'})); } catch(e) { fail(e); b.disabled=false; } };
      }
    };
    const save = () => { for(const k of ['title','url','description','users']) { const x=el.querySelector('#'+k); if(x) state[k]=x.value; } };
    draw();
  };
  const runTask = async b => {
    b.disabled=true; const type=b.dataset.type, seconds=Number(b.dataset.seconds||0);
    openAny(b.dataset.url);
    if(type==='screenshot') {
      const input=document.createElement('input'); input.type='file'; input.accept='image/*';
      input.onchange=async()=>{ const f=input.files?.[0]; if(!f) {b.disabled=false;return;} if(f.size>1000000){notify('Screenshot must be under 1 MB.');b.disabled=false;return;} const reader=new FileReader(); reader.onload=async()=>{try{const r=await api('/task-submit/'+b.dataset.task,{screenshot:reader.result});notify(r.status==='pending'?'Screenshot submitted for review.':'Task completed.');await render();}catch(e){fail(e);b.disabled=false;}};reader.readAsDataURL(f);}; input.click();
    } else if(type==='countdown') {
      let left=Math.max(5,seconds); b.textContent=clock(left*1000); const timer=setInterval(async()=>{left--;b.textContent=clock(left*1000);if(left<=0){clearInterval(timer);try{await api('/task-submit/'+b.dataset.task,{elapsed:seconds});notify('Task completed.');await render();}catch(e){fail(e);b.disabled=false;}}},1000);
    } else { const submit=async()=>{try{const r=await api('/task-submit/'+b.dataset.task,{});if(r.status==='wait'){let left=r.seconds;b.textContent=left+'s';const t=setInterval(()=>{b.textContent=Math.max(0,--left)+'s';if(left<=0){clearInterval(t);submit();}},1000);return;}notify('Task completed.');await render();}catch(e){fail(e);b.disabled=false;b.textContent='Start';}}; setTimeout(submit,3000); }
  };
  await render();
}
function payment({el,every,reload},o){el.innerHTML=`<div class="card center"><div class="designed-icon">${icon('gram',38)}</div><h2>Complete payment</h2><small>Send exactly</small><b class="big">${icon('gram',24)} ${Number(o.amount).toFixed(3)} GRAM</b><input readonly value="${esc(o.address)}"><button class="wide" id="copy">Copy address</button>${o.memo?`<small>Required memo / comment</small><input readonly value="${esc(o.memo)}">`:""}<small>Send GRAM on the TON network only.</small><p id="status">Waiting for payment…</p><div class="steps"><i class="on">Waiting</i><i id="s1">Detected</i><i id="s2">Live</i></div><p id="exp"></p></div><button class="wide" id="back">Back to tasks</button>`;
  el.querySelector('#copy').onclick=()=>navigator.clipboard.writeText(o.address).then(()=>notify('Address copied'));
  el.querySelector('#back').onclick=reload; let n=0,done=false;
  every(async()=>{if(!el.querySelector('#exp')||done)return;const left=new Date(o.expires_at)-Date.now();el.querySelector('#exp').textContent=left>0?'Expires in '+clock(left):'Payment expired.';if(n++%5)return;const r=await api('/order/'+o.id).catch(()=>({}));if(r.status==='detected'||r.status==='completed')el.querySelector('#s1')?.classList.add('on');if(r.status==='completed'){done=true;el.querySelector('#s2')?.classList.add('on');el.querySelector('#status').textContent='Payment confirmed. Task is now live.';celebrate(reload);}} ,1000);
}
function celebrate(done){
  const o=document.createElement('div'); o.className='celebrate'; document.body.append(o);
  const show=(h)=>o.innerHTML=h;
  show('<div class="tick">✓</div><h2>Payment confirmed</h2>');
  setTimeout(()=>show('<div class="spinner"></div><h2>Processing your task…</h2>'),1800);
  setTimeout(()=>{show('<div class="tick">🎉</div><h2>Your task is now live!</h2><button class="wide">Done</button>'+Array.from({length:60},(_,i)=>`<i style="left:${Math.random()*100}%;background:hsl(${i*47},85%,55%);animation-delay:${Math.random()}s"></i>`).join(''));o.querySelector('button').onclick=()=>{o.remove();done();};},3800);
}
function coinIcon(name){const paths={check:'M7 17l3-3 5 4 8-9 3 3-11 12z',plus:'M14 5h4v9h9v4h-9v9h-4v-9H5v-4h9z',wallet:'M5 8h22v18H5zM5 8l3-4h18v4'};return `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#befad6"/><stop offset=".5" stop-color="#35e47b"/><stop offset="1" stop-color="#17bb59"/></linearGradient></defs><rect x="1" y="1" width="30" height="30" rx="10" fill="url(#g)"/><path d="${paths[name]}" fill="white" stroke="#e1fdec" stroke-width=".6"/></svg>`}
