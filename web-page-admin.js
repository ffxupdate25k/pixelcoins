import { api } from "./web-api.js";
import { esc, num, card, fail } from "./web-utils.js";
import { notify, confirmBox } from "./web-telegram.js";
const TABS = ["overview", "users", "tasks", "submissions", "orders", "payouts", "channels", "ads", "settings", "broadcast"];
let tab = "overview";
const form = (fields, label) => `<div class="card">${fields.map(([k, p, v = ""]) => `<input name="${k}" placeholder="${p}" value="${esc(v)}">`).join("")}<button class="wide" id="save">${label}</button></div>`;
const btn = (label, path, body, method = "POST") => `<button data-do='${esc(JSON.stringify([path, body, method]))}'>${label}</button>`;

export default async function admin({ el, go }) {
  el.innerHTML = `<div class="admin-head"><div><small>PIXEL COINS CONTROL CENTER</small><h2>Admin dashboard</h2></div><button id="back">← App</button></div><div class="tabs admin-tabs">${TABS.map((t) => `<button data-t="${t}" class="${t === tab ? "sel" : ""}">${t}</button>`).join("")}</div><div id="body"></div>`;
  el.querySelector("#back").onclick = () => go("mine");
  el.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; go("admin"); }));
  const body = el.querySelector("#body"), at = "/admin/" + tab;
  const [data, links, auto] = await Promise.all([
    tab === "broadcast" ? Promise.resolve(null) : api(at),
    tab === "ads" ? api("/admin/callbacks") : Promise.resolve({}),
    tab === "payouts" ? api("/admin/payout-status") : Promise.resolve(null)
  ]);
  const rows = {
    overview: () => `<div class="grid">${Object.entries(data).map(([k, v]) => `<div class="card"><b>${num(v)}</b><small>${k}</small></div>`).join("")}</div>`,
    users: () => `<div class="card"><b>Find a user</b><input id="user-search" placeholder="Search by Telegram ID, name or username"><small>Search the complete user database. Select a result to edit balances.</small></div><div id="user-results">${data.map(userCard).join("")}</div>` + form([["id", "User ID"], ["energy", "ENERGY to add / remove"], ["gh", "Pixel Coins to add / remove"], ["not_balance", "NOTCOIN to add / remove"], ["banned", "Ban: yes or no"]], "Save user changes"),
    tasks: () => `<div class="card admin-form-card"><h3>New task</h3>
      <label>Title</label><input name="title">
      <label>Description (optional)</label><textarea name="description" rows="3"></textarea>
      <label>Reward (NOTCOIN)</label><input name="reward_not" type="number" min="0" step="0.000001">
      <label>Maximum users who can complete this task</label><input name="max_clicks" type="number" min="0" value="0"><small>0 = unlimited. When the limit is reached, the task is automatically removed.</small>
      <label>How is it verified?</label><select name="task_type"><option value="screenshot">Screenshot: user uploads proof, admin approves</option><option value="countdown" selected>Timer: user opens a link, then waits out a countdown</option><option value="autoverify">Auto: bot checks channel/group membership</option></select>
      <div class="row"><small>Phase (set automatically from the link)</small><b id="phase">-</b></div>
      <label>Link users open</label><input name="url" placeholder="@username or https://t.me/username">
      <div id="cd"><label>Countdown (seconds)</label><input name="countdown_seconds" type="number" min="5" max="3600" value="15"><small>The reward is credited automatically once this many seconds pass after the user taps Start.</small></div>
      <label><input type="checkbox" id="active" checked style="width:auto"> Task is active</label>
      <button class="wide gold" id="save">Save task</button><button class="wide" id="cancel">Cancel</button></div>`
      + data.map((t) => card(esc(t.title), `${t.clicks}/${t.max_clicks || '∞'} users · ${esc(t.task_type)} · ${t.active ? 'Active' : 'Off'}`, t.active ? btn("Remove", `${at}/${t.id}`, null, "DELETE") : btn("Activate", `${at}/${t.id}`, {}))).join(""),
    submissions: () => data.map(s => card(esc(s.title), `User ${s.user_id} · Task #${s.task_id} · ${new Date(s.created_at).toLocaleString()}${s.screenshot_data ? " · Screenshot attached" : ""}`, (s.screenshot_data ? `<img class="submission-shot" src="${s.screenshot_data}" alt="Task screenshot">` : "") + btn("Approve", `${at}/${s.id}`, {approved:true}) + btn("Reject", `${at}/${s.id}`, {approved:false}))).join(""),
    orders: () => data.map((o) => card(`#${o.id} · ${o.amount} GRAM`, `${o.user_id} · ${o.clicks} clicks · ${o.status}`)).join(""),
    payouts: () => `<div class="card"><b>Auto-payout is ${auto.on && auto.key ? "on" : "off"}</b><small>${!auto.key ? "Add your PTExchange key in Settings." : !auto.on ? "Set payouts enabled to 1 in Settings." : "Sending " + esc(auto.symbol) + " through PTExchange."}</small><small>Check your wallet history before acting. Mark paid only if it was sent; Refund only if it was not.</small></div>`
      + data.map((w) => card(`${w.amount} NOT · ${w.status}`, esc(`${w.user_id} · ${w.wallet} ${w.note || ""}`), (w.status === "queued" ? btn("Send now", `${at}/${w.id}/send`, {}) : "") + btn("Paid", `${at}/${w.id}`, { paid: true }) + btn("Refund", `${at}/${w.id}`, { paid: false }))).join(""),
    channels: () => form([["chat", "@channelname (make the bot an admin)"]], "Add channel") + data.map((c) => card(esc(c.chat), "Required", btn("Remove", `${at}/${c.id}`, null, "DELETE"))).join(""),
    ads: () => Object.entries(links).map(([n, u]) => `<div class="card"><small>${n} reward link (keep private)</small><input readonly value="${esc(u)}"></div>`).join("") + form([["name", "Network name"], ["script", "Script link (new networks)"], ["placement", "Zone or block ID"]], "Save network")
      + data.filter((a) => a.active).map((a) => card(esc(a.name), esc(a.placement || "No ID yet"), btn("Off", `${at}/${a.id}`, null, "DELETE"))).join(""),
    settings: () => `<div class="card"><small>PTExchange key: ${data.ptx_key_saved ? "saved. Leave empty to keep it." : "not set"}. Put an emoji ID in box 1, then type {1} in any bot message.</small>
      ${Object.entries(data).filter(([k]) => !k.endsWith("_saved")).map(([k, v]) => {
        if (['welcome_message','dashboard_popup_message','payout_message'].includes(k)) return `<small>${k.replace(/_/g,' ')}</small><textarea name="${k}" rows="4">${esc(v)}</textarea>`;
        if (['dashboard_popup_enabled','payouts_enabled'].includes(k)) return `<label class="setting-toggle"><span><b>${k === 'dashboard_popup_enabled' ? 'Dashboard popup message' : 'Automatic withdrawals'}</b><small>${k === 'dashboard_popup_enabled' ? 'Show the announcement popup on the user dashboard.' : 'Automatically send new withdrawal requests using your configured payout provider. Turn off to handle requests manually.'}</small></span><input type="checkbox" name="${k}" value="1" ${Number(v) === 1 ? 'checked' : ''}></label>`;
        return `<small>${({'energy_to_not_rate':'ENERGY conversion · NOTCOIN per ENERGY (default 0.30)','not_price_min':'Task reward rate · lowest NOTCOIN price in USD','not_price_max':'Task reward rate · highest NOTCOIN price in USD','premium_emoji_ids':'Premium Telegram emoji IDs (comma-separated)','click_price':'GRAM cost per task user','payout_symbol':'Payout token symbol (for example NOT or USDT)','ad_trust_app':'Count ads as soon as the app finishes them (1 = yes, 0 = only on network callback)'}[k] || k.replace(/_/g, ' ').replace(/\bgh\b/, 'Pixel Coins'))}</small><input name="${k}" type="${k.endsWith("_key") ? "password" : "text"}" autocomplete="off" value="${esc(v)}">`;
      }).join("")}<button class="wide" id="save">Save settings</button></div>`,
    broadcast: () => `<div class="card"><b>Broadcast center</b><small>Send a message or photo with up to five inline URL buttons.</small><label>Message / photo caption</label><textarea name="text" rows="5" placeholder="Write your announcement…"></textarea><label>Optional photo</label><input type="file" id="broadcast-photo" accept="image/*"><div class="broadcast-buttons"><label>Inline buttons</label><div class="broadcast-button-row"><input class="button-label" placeholder="Button text"><input class="button-url" placeholder="https://destination-link"></div></div><button type="button" id="add-broadcast-button">＋ Add button</button><button class="wide" id="save">Send broadcast</button></div>`
  };
  body.innerHTML = rows[tab]() || `<div class="card">Nothing here yet.</div>`;
  const run = async (path, payload, method) => {
    if (!(await confirmBox("Are you sure?"))) return;
    try { await api(path, payload, method); notify("Done"); go("admin"); } catch (e) { fail(e); }
  };
  body.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => run(...JSON.parse(b.dataset.do))));
  const pickUsers = () => body.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { body.querySelector("[name=id]").value = b.dataset.u; window.scrollTo(0, 0); }));
  pickUsers();
  const search = body.querySelector("#user-search");
  if (search) { let timer; search.oninput = () => { clearTimeout(timer); timer=setTimeout(async()=>{ try { const found=await api("/admin/users?q="+encodeURIComponent(search.value)); body.querySelector("#user-results").innerHTML=found.map(userCard).join("") || '<div class="card">No users found.</div>'; pickUsers(); } catch(e){fail(e);} },250); }; }
  const addBroadcastButton = body.querySelector('#add-broadcast-button');
  if (addBroadcastButton) addBroadcastButton.onclick = () => { const wrap=body.querySelector('.broadcast-buttons'); if(wrap.querySelectorAll('.broadcast-button-row').length>=5) return notify('Maximum five buttons.'); const row=document.createElement('div'); row.className='broadcast-button-row'; row.innerHTML='<input class="button-label" placeholder="Button text"><input class="button-url" placeholder="https://destination-link"><button type="button" class="remove-broadcast-button">×</button>'; wrap.append(row); row.querySelector('.remove-broadcast-button').onclick=()=>row.remove(); };
  body.querySelectorAll('.remove-broadcast-button').forEach(b=>b.onclick=()=>b.closest('.broadcast-button-row').remove());
  const type = body.querySelector('[name=task_type]');
  if (type) { type.onchange=()=>body.querySelector('#cd').hidden=type.value!=='countdown'; body.querySelector('[name=url]').oninput=e=>{const v=e.target.value.trim(); body.querySelector('#phase').textContent=!v?'-':/bot(\?|\/|$)/i.test(v)?'Bot':/^@|t\.me\//i.test(v)?'Channel / group':'Website';}; body.querySelector('#cancel').onclick=()=>go('admin'); }
  const emojiBox = body.querySelector('[name=premium_emoji_ids]');
  if (emojiBox) { const ids=emojiBox.value.split(','); emojiBox.type='hidden'; const box=document.createElement('div'); box.innerHTML=Array.from({length:10},(_,i)=>`<small>{${i+1}} emoji ID</small><input class="emo" inputmode="numeric" value="${esc((ids[i]||'').trim())}">`).join(''); emojiBox.after(box); box.oninput=()=>emojiBox.value=[...box.querySelectorAll('.emo')].map(x=>x.value.trim()).join(','); }
  const splash = body.querySelector('[name=splash_image]');
  if (splash) { splash.type='hidden'; const pick=document.createElement('input'); pick.type='file'; pick.accept='image/*'; splash.before('Loading screen picture (your bot profile)', pick);
    pick.onchange=()=>{const img=new Image(); img.onload=()=>{const c=document.createElement('canvas'); c.width=c.height=256; const m=Math.min(img.width,img.height); c.getContext('2d').drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,256,256); splash.value=c.toDataURL('image/jpeg',.85);}; img.src=URL.createObjectURL(pick.files[0]);}; }
  const welcome = body.querySelector('[name=welcome_message]');
  if (welcome) { const texts=['👋 <b>Welcome to Pixel Coins!</b>\n\n⛏ Mine ENERGY\n✅ Complete tasks\n👥 Invite friends\n\nTap below to start.','🚀 <b>You are in!</b>\n\nYour Pixel Coins rig is ready. Open the app, claim your ENERGY and check today’s tasks.','🎉 <b>Hello and welcome!</b>\n\nCollect your daily bonus, finish simple tasks and grow your mining power.\n\nPress the button to begin.','💚 <b>Pixel Coins is ready for you</b>\n\nMine, complete tasks and invite your friends, all inside one Mini App.']; let n=Math.floor(Math.random()*texts.length); const gen=document.createElement('button'); gen.type='button'; gen.className='wide'; gen.textContent='✨ Generate start message'; welcome.after(gen); gen.onclick=()=>{welcome.value=texts[n++%texts.length];}; }
  if (tab === 'ads') [['monetag','Monetag','Monetag zone ID'],['adsgram','Adsgram','Adsgram reward block ID']].reverse().forEach(([key,name,label])=>{ const box=document.createElement('div'); box.className='card'; box.innerHTML=`<label>${label}</label><input value="${esc(data.find(a=>a.key===key)?.placement||'')}"><button class="wide">Save ${name} ID</button>`; box.querySelector('button').onclick=async()=>{try{await api(at,{name,placement:box.querySelector('input').value.trim()});notify('Saved');go('admin');}catch(e){fail(e);}}; body.prepend(box); });
  const save = body.querySelector("#save");
  if (save) save.onclick = async () => {
    const v = Object.fromEntries([...body.querySelectorAll("[name]")].map((i) => [i.name, i.type === "checkbox" ? (i.checked ? "1" : "0") : i.value.trim()]));
    if (tab === 'tasks') v.active = body.querySelector('#active').checked;
    if (tab === 'broadcast') { v.buttons=[...body.querySelectorAll('.broadcast-button-row')].map(row=>({text:row.querySelector('.button-label').value.trim(),url:row.querySelector('.button-url').value.trim()})).filter(x=>x.text&&x.url); const file=body.querySelector('#broadcast-photo')?.files?.[0]; if(file){ if(file.size>1400000) return notify('Photo must be under 1.4 MB.'); v.photo=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);}); } return run(at,v); }
    if (tab !== "users") return run(at, v);
    run(`${at}/${Number(v.id)}`, { energy: v.energy, gh: v.gh, not_balance: v.not_balance, banned: v.banned === "yes" ? true : v.banned === "no" ? false : undefined });
  };
}

function userCard(u) { return card(esc(u.username ? '@'+u.username : u.name || 'Telegram user'), `ID ${u.id} · ${num(u.energy)} ENERGY · ${num(u.gh)} PC · ${Number(u.not_balance||0).toFixed(6)} NOTCOIN${u.banned ? ' · BANNED' : ''}`, `<button data-u="${u.id}">Manage</button>`); }
