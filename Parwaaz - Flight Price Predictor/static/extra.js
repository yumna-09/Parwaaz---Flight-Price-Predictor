// Naye features: return ticket, route compare, globe, sound, chatbot, experiments.
import { api } from './engine.js';
const $ = s => document.querySelector(s);
const money = v => 'PKR ' + Math.round(v).toLocaleString('en-PK');
let meta, globe;

// fare form ki settings + naya route aur days
function quote(from, to, days) {
  const q = Object.fromEntries(new FormData($('#fare')));
  Object.assign(q, { source_city: from, destination_city: to, duration: '' });
  if (days) q.days_left = days;
  return api('/api/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
}
const show = (a, b) => globe?.route(a, b);

api('/api/meta').then(d => {
  meta = d;
  const cities = [...new Set([...d.options.source_city, ...d.options.destination_city])];
  $('#ask').elements.q.placeholder = `${cities[0]} to ${cities[1]}?`;
  const pick = { a: 0, b: 1, c: 0, d: 2 };
  for (const form of [$('#ret'), $('#cmp')]) form.querySelectorAll('select').forEach(s => {
    s.innerHTML = cities.map(c => `<option>${c.replace(/[<&]/g, '')}</option>`).join('');
    s.selectedIndex = pick[s.name] % cities.length;
  });
  for (const n of ['go', 'back']) $('#ret').elements[n].max = d.maxDays;
  // globe tabhi banta hai jab section nazar aaye
  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    import('./globe.js').then(m => { globe = m.createGlobe($('#globe')); show($('#ret').elements.a.value, $('#ret').elements.b.value); })
      .catch(() => { $('#globe').replaceWith('3D globe is not supported on this device.'); });
  }).observe($('#globe'));
}).catch(() => {});

$('#ret').onsubmit = async e => {
  e.preventDefault();
  const { a, b, go, back } = Object.fromEntries(new FormData(e.target)), out = $('#retOut');
  if (+back < +go) { out.textContent = 'Return must be on or after departure.'; return; }
  try {
    const [x, y] = await Promise.all([quote(a, b, go), quote(b, a, back)]);
    out.textContent = `Going ${money(x.total)} + return ${money(y.total)} = ${money(x.total + y.total)} for ${x.passengers} passenger(s). Priced as two one-way tickets.`;
    show(a, b); announce(a, b);
  } catch (err) { out.textContent = err.message; }
};

$('#cmp').onsubmit = async e => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  try {
    const r = await Promise.all([quote(v.a, v.b), quote(v.c, v.d)]);
    const low = Math.min(r[0].total, r[1].total);
    $('#cmpOut').innerHTML = r.map(x => `<div class="card"><h3>${x.query.source_city} to ${x.query.destination_city}</h3><p class="verdict">${money(x.total)}</p><p>Range per ticket ${money(x.low)} to ${money(x.high)}<br>About ${x.query.duration} h<br>${x.total === low ? 'Cheaper option' : money(x.total - low) + ' more'}</p></div>`).join('');
    show(v.a, v.b);
  } catch (err) { $('#cmpOut').textContent = err.message; }
};

/* ---------- sound ---------- */
let ctx, on = false;
function engine() {
  ctx = new AudioContext();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0, last = 0; i < d.length; i++) d[i] = (last = (last + .02 * (Math.random() * 2 - 1)) / 1.02) * 3;
  const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = buf; src.loop = true; low.frequency.value = 420; gain.gain.value = .08;
  src.connect(low).connect(gain).connect(ctx.destination); src.start();
}
function announce(a, b) {
  if (!on || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`Attention please. Parwaaz flight from ${a} to ${b} is now boarding.`);
  u.lang = 'en-GB'; u.rate = .9; speechSynthesis.speak(u);
}
$('#snd').onclick = () => {
  on = !on;
  $('#snd').textContent = on ? 'Sound on' : 'Sound off'; $('#snd').setAttribute('aria-pressed', on);
  if (!ctx) engine();
  if (on) { ctx.resume(); announce($('#ret').elements.a.value, $('#ret').elements.b.value); }
  else { ctx.suspend(); speechSynthesis?.cancel(); }
};

/* ---------- chatbot (Groq, offline fallback) ---------- */
const past = [];
async function reply(text) {
  if (!meta) return 'Data is still loading. Try again in a moment.';
  const low = text.toLowerCase(), cities = meta.options.source_city.filter(c => low.includes(c.toLowerCase())).sort((x, y) => low.indexOf(x.toLowerCase()) - low.indexOf(y.toLowerCase()));
  let fact = '';
  if (cities.length >= 2) { const r = await quote(cities[0], cities[1]); fact = `${cities[0]} to ${cities[1]}: about ${money(r.price)} per ticket (${r.query.class}, ${r.query.airline}, ${r.query.days_left} days left). Estimate only.`; }
  past.push({ role: 'user', content: text });
  let answer;
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: past.slice(-8), fact }) });
    if (!r.ok) throw 0;
    answer = (await r.json()).reply;
  } catch { answer = fact || 'The AI assistant is offline. Send two city names for a fare estimate.'; }
  past.push({ role: 'assistant', content: answer });
  return answer;
}
const say = (who, t) => { const p = document.createElement('p'); p.className = who; p.textContent = t; $('#log').append(p); $('#log').scrollTop = 1e6; return p; };
$('#chatBtn').onclick = () => {
  const box = $('#chat'); box.hidden = !box.hidden; $('#chatBtn').setAttribute('aria-expanded', !box.hidden);
  if (!$('#log').children.length) say('bot', 'Assalam o alaikum! Ask about a route or how to use the site.');
};
$('#ask').onsubmit = async e => {
  e.preventDefault(); const q = e.target.elements.q.value.trim(); if (!q) return;
  e.target.reset(); say('me', q); const p = say('bot', 'Typing…');
  p.textContent = await reply(q).catch(err => err.message);
};
