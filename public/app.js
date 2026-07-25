let state;
const $ = id => document.getElementById(id);
const toast = message => { $('toast').textContent = message; $('toast').classList.add('show'); setTimeout(() => $('toast').classList.remove('show'), 2800); };
async function api(url, options) { const r = await fetch(url, options); const data = await r.json(); if (!r.ok) throw new Error(data.error); return data; }
function renderHistory(items) {
  if (!items.length) return;
  const item = items[0]; $('history').className = ''; $('history').innerHTML = `<div class="history-card"><img src="${item.imageUrl}"><div><b>${item.demo ? 'Demo flyer preview' : 'AI-generated campaign'}</b><p>${item.caption}</p><small>${new Date(item.createdAt).toLocaleString()}</small></div></div>`;
}
async function load() {
  state = await api('/api/state'); $('enabled').checked = state.schedule.enabled; $('time').value = state.schedule.time; $('timezone').value = state.schedule.timezone;
  const connected = Object.values(state.connected).filter(Boolean).length - (state.connected.openai ? 1 : 0); $('channelCount').innerHTML = `${connected} <sup>/ 2</sup>`;
  for (const [short,key] of [['fb','facebook'],['tt','tiktok']]) { if(state.connected[key]) { $(`${short}Status`).textContent='Connected and ready'; $(`${short}Dot`).classList.add('on'); } }
  $('postCount').textContent = state.history.filter(x => new Date(x.createdAt).getMonth() === new Date().getMonth()).length;
  if (state.nextRun) $('nextRun').textContent = new Date(state.nextRun).toLocaleString([], { weekday:'long', hour:'numeric', minute:'2-digit' }); renderHistory(state.history);
}
$('save').onclick = async () => { try { await api('/api/settings', { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ schedule:{enabled:$('enabled').checked,time:$('time').value,timezone:$('timezone').value}, campaign:state.campaign }) }); toast('Schedule saved'); load(); } catch(e) { toast(e.message); } };
$('create').onclick = async () => { const b=$('create'); b.disabled=true; b.textContent='✦ Creating your flyer…'; try { const post=await api('/api/generate',{method:'POST'}); toast(post.demo?'Demo flyer created — add OpenAI to go live':'Your new flyer is ready'); await load(); } catch(e){toast(e.message)} finally{b.disabled=false;b.textContent='＋ Create a post'} };
load().catch(e => toast(e.message));
