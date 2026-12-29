import { api } from './engine.js';
import './extra.js';
import './glass.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const nice = v => String(v).replace(/_/g, ' ').replace('two or more', '2+').replace(/\b\w/g, c => c.toUpperCase());
const money = v => 'PKR ' + Math.round(v).toLocaleString('en-PK');
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

let hide;
function island(t) { const i = $('#island'); i.textContent = t; i.classList.add('on'); clearTimeout(hide); hide = setTimeout(() => i.classList.remove('on'), 2600); }
function animate(btn, job) {
  if (btn.dataset.busy) return;
  const label = btn.textContent; btn.dataset.busy = 1; btn.textContent = 'Downloading…'; btn.classList.add('filling');
  setTimeout(() => {
    job(); btn.classList.replace('filling', 'done'); btn.textContent = 'Downloaded'; island('File saved to your device');
    setTimeout(() => { btn.classList.remove('done'); btn.textContent = label; delete btn.dataset.busy; }, 2200);
  }, 1400);
}

const STEPS = [['Welcome to Parwaaz', 'Estimate a flight fare in rupees. This site does not sell tickets.'], ['Fill in your trip', 'In Fare estimate, choose cities, airline, class and days left, then press Get estimate.'], ['Explore in 3D', 'Press Choose your seat to look inside the aircraft. Trip planner shows your route on the globe.'], ['Save and ask', 'Download your ticket or history, or ask the assistant at the bottom right.']];
let step = 0;
const paint = () => { $('#tt').textContent = STEPS[step][0]; $('#tx').textContent = STEPS[step][1]; $('#next').textContent = step === STEPS.length - 1 ? 'Start' : 'Next'; };
const tour = () => { step = 0; paint(); $('#tour').showModal(); };
$('#next').onclick = () => { if (++step < STEPS.length) paint(); else $('#tour').close(); };
$('#skip').onclick = () => $('#tour').close();
$('#how').onclick = e => { e.preventDefault(); tour(); };
setTimeout(tour, 1200);

/* ---------- theme ---------- */
let scene = null;
const auto = () => { const h = new Date().getHours(); return h >= 5 && h < 8 ? 'sunrise' : h >= 8 && h < 17 ? 'morning' : h >= 17 && h < 20 ? 'sunset' : 'night'; };
function theme(t, save) {
  document.documentElement.dataset.theme = t;
  $$('#themes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  scene?.setTheme(t); $('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--sky1').trim(); if (save) store.set('theme', t);
}
$('#themes').onclick = e => e.target.dataset.t && theme(e.target.dataset.t, true);
theme(store.get('theme') || auto());

/* ---------- 3D stage ---------- */
const stage = $('#home'), tip = $('#tip');
function mode(m) {
  stage.dataset.view = m; scene?.setMode(m);
  $$('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  if (m === 'seats') zonePress(innerWidth / innerHeight < .9 ? '1' : 'all');
}
const zonePress = z => $$('#zones button').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === z));
$('#modes').onclick = e => e.target.dataset.m && mode(e.target.dataset.m);
$('#zones').onclick = e => { const z = e.target.dataset.z; if (z) { scene.setZone(z); zonePress(z); } };
$$('[data-act=seats]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); mode('seats'); }));
const kind = s => s.business ? 'Business' : 'Economy';
const place = l => /[AF]$/.test(l) ? 'window' : /[CD]$/.test(l) ? 'aisle' : 'middle';
function onSeat(s) {
  $('#seatNo').textContent = 'Seat ' + s.label;
  $('#seatInfo').textContent = `${kind(s)}, ${place(s.label)} seat`;
  $('#sit').disabled = $('#useSeat').disabled = false;
  const c = $('#fare').elements['class']; if ([...c.options].some(o => o.value === kind(s))) c.value = kind(s);
}
$('#sit').onclick = () => mode('window');
$('#useSeat').onclick = () => $('#predict').scrollIntoView();
import('./scene.js').then(async ({ createScene }) => {
  await document.fonts.load('800 78px Head').catch(() => {});
  scene = createScene(stage, $('#sky'), {
    onSeat, onPlane: () => mode('seats'),
    onHover: (s, x, y) => { tip.hidden = !s; if (s) { tip.textContent = `${s.label} · ${kind(s)} ${place(s.label)}`; tip.style.left = x + 'px'; tip.style.top = y + 'px'; } },
  });
  scene.setTheme(document.documentElement.dataset.theme);
  scene.attachDock($('#dock'), $('#scene'), boarding);
}).catch(err => { console.error(err); stage.classList.add('flat'); $('#scene').classList.add('boarding'); }).finally(() => setTimeout(() => $('#splash').classList.add('off'), 600));
mode('outside');

// The hero aircraft becomes a continuous scroll companion and settles at the footer.
const skyCanvas = $('#sky');
let journeyFrame = 0;
function updateJourney() {
  journeyFrame = 0;
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  const progress = reduce ? 0 : Math.max(0, Math.min(1, scrollY / maxScroll));
  scene?.setJourneyProgress(progress);
  const heroRect = stage.getBoundingClientRect();
  skyCanvas.style.pointerEvents = heroRect.bottom > 80 && heroRect.top < innerHeight - 80 ? 'auto' : 'none';
  document.body.classList.toggle('journey-active', progress > .005);
}
addEventListener('scroll', () => {
  if (!journeyFrame) journeyFrame = requestAnimationFrame(updateJourney);
}, { passive: true });
addEventListener('resize', updateJourney, { passive: true });
updateJourney();

/* ---------- glass nav and mouse effects ---------- */
const rail = $('#rail'), glider = $('.glider'), links = $$('#rail a');
let current = links[0];
const glide = a => glider.style.transform = `translateY(${a.offsetTop}px)`;
links.forEach(a => { a.addEventListener('pointerenter', () => glide(a)); a.addEventListener('focus', () => glide(a)); });
rail.addEventListener('pointerleave', () => glide(current));
const spy = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  current = links.find(a => a.hash === '#' + e.target.id && !a.dataset.act) || current;
  links.forEach(a => a.toggleAttribute('aria-current', a === current)); glide(current);
}), { rootMargin: '-45% 0px -50% 0px' });
$$('main>section').forEach(s => spy.observe(s)); glide(current);
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce) {
  const follow = (el, fn) => { el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); fn((e.clientX - b.left) / b.width - .5, (e.clientY - b.top) / b.height - .5); }); el.addEventListener('pointerleave', () => fn(0, 0)); };
  $$('.btn').forEach(el => follow(el, (x, y) => { el.style.setProperty('--mx', x * 6 + 'px'); el.style.setProperty('--my', y * 4 + 'px'); el.style.setProperty('--rx', -y * 18 + 'deg'); el.style.setProperty('--ry', x * 18 + 'deg'); }));
  $$('.tilt').forEach(el => follow(el, (x, y) => { el.style.setProperty('--tx', -y * 3 + 'deg'); el.style.setProperty('--ty', x * 3 + 'deg'); }));
  follow(rail, (x, y) => rail.style.transform = `perspective(700px) rotateY(${x * 7}deg) rotateX(${-y * 3}deg)`);
}

/* ---------- charts ---------- */
const hbars = (rows, fmt = money) => { const max = Math.max(...rows.map(r => r.value), 1e-9); return rows.map(r => `<div class="hbar"><span>${esc(nice(r.name))}</span><div><i style="width:${Math.max(r.value, 0) / max * 100}%"></i></div><b>${fmt(r.value)}</b></div>`).join(''); };
function line(values) {
  const n = values.length, lo = Math.min(...values) * .95, hi = Math.max(...values) * 1.03;
  const x = i => 62 + (n > 1 ? (n - 1 - i) / (n - 1) : .5) * 320, y = v => 170 - (v - lo) / (hi - lo || 1) * 150;
  const pts = values.map((v, i) => `${x(i)},${y(v)}`);
  return `<svg class="chart" viewBox="0 0 400 200" role="img" aria-label="Estimated fare by days left"><path d="M62 170H382" stroke="currentColor" opacity=".3"/><polyline points="${pts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3"/>${pts.map((p, i) => `<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="${n < 25 ? 3 : 1.8}" fill="var(--door)"><title>${i + 1} days: ${money(values[i])}</title></circle>`).join('')}
  <text x="0" y="22">${Math.round(hi / 1000)}k</text><text x="0" y="170">${Math.round(lo / 1000)}k</text><text x="62" y="190">${n} days left</text><text x="382" y="190" text-anchor="end">1 day left</text></svg>`;
}
function scatter(points) {
  const max = Math.max(...points.flat()), s = v => v / max;
  return `<svg class="chart" viewBox="0 0 400 280" role="img" aria-label="Actual against predicted fares"><path d="M40 250 390 10" stroke="var(--accent)" stroke-width="2"/>${points.map(([a, p]) => `<circle cx="${40 + s(a) * 350}" cy="${250 - s(p) * 240}" r="2.2" fill="var(--door)" opacity=".6"/>`).join('')}<path d="M40 10V250H390" fill="none" stroke="currentColor" opacity=".35"/><text x="215" y="272" text-anchor="middle">Actual fare</text><text x="12" y="130" transform="rotate(-90 12 130)" text-anchor="middle">Predicted</text></svg>`;
}

/* ---------- data ---------- */
const fare = $('#fare'), f = fare.elements;
let meta, last;
const fill = (sel, values, fmt = nice) => sel.innerHTML = values.map(v => `<option value="${esc(v)}">${esc(fmt(v))}</option>`).join('');
const same = v => v;
api('/api/meta').then(d => {
  meta = d;
  for (const [k, v] of Object.entries(d.options)) fill(f[k], v, k === 'airline' || k.endsWith('city') ? same : nice);
  if (d.options.source_city.includes('Karachi')) f.source_city.value = 'Karachi';
  if (d.options.destination_city.includes('Lahore')) f.destination_city.value = 'Lahore';
  if (f.source_city.value === f.destination_city.value) f.destination_city.selectedIndex = (f.source_city.selectedIndex + 1) % f.destination_city.length;
  if (scene?.seat) onSeat(scene.seat);
  f.days_left.max = d.maxDays; $('#bform').elements.days.max = d.maxDays;
  fill($('#bform').elements.home, d.options.source_city, same);
  if (d.options.source_city.includes('Karachi')) $('#bform').elements.home.value = 'Karachi';
  $('#demoNote').hidden = d.real;
  $('#sRec').textContent = d.stats.records.toLocaleString(); $('#sAvg').textContent = money(d.stats.average); $('#sRoutes').textContent = d.stats.routes;
  const avg = () => $('#cAvg').innerHTML = hbars(d.averages[$('#avgBy').value]); $('#avgBy').onchange = avg; avg();
  const flat = d.heat.values.flat().filter(v => v != null), lo = Math.min(...flat), hi = Math.max(...flat);
  $('#heat').innerHTML = `<tr><th>From / To</th>${d.heat.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>` + d.heat.rows.map((r, i) => `<tr><th>${esc(r)}</th>${d.heat.values[i].map(v => { if (v == null) return '<td></td>'; const t = (v - lo) / (hi - lo || 1); return `<td style="background:color-mix(in srgb,var(--accent) ${Math.round(t * 70)}%,var(--card));color:${t > .55 ? 'var(--on)' : 'var(--ink)'}">${Math.round(v / 1000)}k</td>`; }).join('')}</tr>`).join('');
  const top = d.scores[0];
  $('#mBest').textContent = d.best; $('#mR2').textContent = top.R2.toFixed(3); $('#mMae').textContent = money(top.MAE);
  $('#scores').innerHTML = '<tr><th>Model</th><th>R²</th><th>MAE</th><th>RMSE</th></tr>' + d.scores.map(s => `<tr><td>${s.Model}</td><td>${s.R2.toFixed(3)}</td><td>${money(s.MAE)}</td><td>${money(s.RMSE)}</td></tr>`).join('');
  $('#scatter').innerHTML = scatter(d.sample);
  $('#cImp').innerHTML = hbars(d.importance, v => v.toFixed(3));
}).catch(e => $('#err').textContent = e.message);

f.days_left.oninput = () => $('#daysOut').textContent = f.days_left.value;
fare.onsubmit = async e => {
  e.preventDefault();
  const btn = $('#go'); $('#err').textContent = ''; btn.disabled = true; btn.textContent = 'Predicting…'; btn.classList.add('loading'); island('Calculating your fare');
  const wait = new Promise(r => setTimeout(r, 1200));
  try {
    const d = await api('/api/predict', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(fare))) });
    last = { ...d, seat: scene?.seat?.label && kind(scene.seat) === d.query.class ? scene.seat.label : 'Not chosen' };
    await wait; show(last); island('Fare ready: ' + money(last.price));
    $('#pass').closest('.feed').scrollIntoView({ behavior: 'smooth', block: 'center' });
    const h = history(); h.unshift({ ...d.query, seat: last.seat, passengers: d.passengers, price_per_ticket: d.price }); store.set('history', JSON.stringify(h.slice(0, 50))); renderHistory();
  } catch (err) { $('#err').textContent = err.message; }
  btn.classList.remove('loading'); btn.disabled = false; btn.textContent = 'Get estimate';
};
function show(d) {
  const q = d.query, pass = $('#pass');
  pass.classList.remove('out'); void pass.offsetHeight;
  $('#pFrom').textContent = q.source_city; $('#pTo').textContent = q.destination_city;
  $('#pMeta').innerHTML = [['Airline', q.airline], ['Class', q.class], ['Seat', d.seat], ['Departure', nice(q.departure_time)], ['Arrival', nice(q.arrival_time)], ['Stops', nice(q.stops)], ['Duration', q.duration + ' h'], ['Days left', q.days_left], ['Passengers', d.passengers]].map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
  $('#pPrice').textContent = money(d.price);
  $('#pRange').innerHTML = `Range ${money(d.low)} to ${money(d.high)}<br><strong>Total (${d.passengers}): ${money(d.total)}</strong>`;
  pass.classList.add('out'); $('#download').hidden = false; $('#result').hidden = false;
  $('#verdict').textContent = d.saving > d.price * .05
    ? `Wait: the model expects about ${money(d.saving)} less per ticket ${d.bestDay} days before the flight. Fares can also rise, so this is only an estimate.`
    : 'Book now: the model sees no meaningful saving from waiting.';
  $('#rBest').textContent = d.bestDay + ' days before'; $('#rSave').textContent = money(d.saving);
  const c = d.airlines[0]; $('#rCheap').textContent = c.name;
  if (d.routeAverage) {
    const max = Math.max(d.price, d.routeAverage) * 1.4, diff = d.price - d.routeAverage;
    $('#meter').innerHTML = hbars([{ name: 'This fare', value: d.price }, { name: 'Route average', value: d.routeAverage }, ]) + `<p>${money(Math.abs(diff))} ${diff > 0 ? 'above' : 'below'} the average for this route and class.</p>`;
  } else $('#meter').textContent = 'No past data for this route and class.';
  $('#cSlots').innerHTML = hbars(d.slots); $('#cFuture').innerHTML = line(d.future); $('#cAir').innerHTML = hbars(d.airlines);
}
function save(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
$('#download').onclick = e => animate(e.currentTarget, () => { const q = last.query; save('fare_summary.txt', `${q.source_city} to ${q.destination_city}\nAirline: ${q.airline}\nClass: ${q.class}\nSeat: ${last.seat}\nDays before flight: ${q.days_left}\nEstimated fare per ticket: ${money(last.price)}\nPassengers: ${last.passengers}\nTotal: ${money(last.total)}\n(Estimate only, not a booking)`, 'text/plain'); });

$('#bform').onsubmit = async e => {
  e.preventDefault(); const box = $('#places');
  try {
    const d = await api('/api/budget?' + new URLSearchParams(new FormData(e.target)));
    box.innerHTML = d.rows.length ? d.rows.map(r => `<div class="card"><b>${esc(r.destination_city)}</b>${esc(r.airline)}, about ${(+r.duration).toFixed(1)} h<b>${money(r.price)}</b></div>`).join('')
      : `<p>${d.cheapest ? 'Nothing within this budget. The cheapest estimate is ' + money(d.cheapest) + '.' : 'No direct economy flights from this city in the data.'}</p>`;
  } catch (err) { box.textContent = err.message; }
};

function history() { try { return JSON.parse(store.get('history')) || []; } catch { return []; } }
function renderHistory() {
  const h = history(); $('#csv').disabled = $('#clear').disabled = !h.length;
  $('#hist').innerHTML = h.length ? `<tr>${Object.keys(h[0]).map(k => `<th>${esc(nice(k))}</th>`).join('')}</tr>` + h.map(r => `<tr>${Object.values(r).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') : '<tr><td>No predictions yet. Fill the fare form to see them here.</td></tr>';
}
$('#clear').onclick = () => { store.set('history', '[]'); renderHistory(); };
$('#csv').onclick = e => animate(e.currentTarget, () => { const h = history(); save('predictions.csv', [Object.keys(h[0]), ...h.map(Object.values)].map(r => r.map(v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv'); });
renderHistory();

/* ---------- footer: passengers boarding ---------- */
const skin = ['#f1c7a5', '#c98d66', '#8d5a3b', '#e8b48e', '#a86f48'];
const bag = (c) => `<g><path d="M76 96v22" stroke="#26374D" stroke-width="3" fill="none"/><rect x="68" y="116" width="26" height="40" rx="6" fill="${c}"/><path d="M75 122v28M87 122v28" stroke="#ffffff55" stroke-width="2"/><circle class="wheel" cx="73" cy="160" r="4" fill="#111a29"/><circle class="wheel" cx="89" cy="160" r="4" fill="#111a29"/></g>`;
const cart = `<g><path d="M62 90 72 148h28" stroke="#26374D" stroke-width="4" fill="none"/>${[['#8a6a52', 126], ['#9DB2BF', 108], ['#536D82', 90]].map(([c, y]) => `<rect x="70" y="${y}" width="30" height="18" rx="4" fill="${c}"/>`).join('')}<circle class="wheel" cx="84" cy="156" r="9" fill="#111a29"/></g>`;
const people = [
  { top: '#536D82', leg: '#26374D', hair: '#2a1d16', extra: bag('#26374D') },
  { top: '#9c4a57', leg: '#9c4a57', hair: '#4a2c1c', dupatta: '#e9b7a8', extra: bag('#9DB2BF') },
  { top: '#DDE6ED', leg: '#8d9bab', hair: '#161616', back: '#c97b3d' },
  { top: '#3d6b5a', leg: '#2e3b4e', hair: '#d8c08a', cap: '#26374D', extra: cart },
  { top: '#e8e0d2', leg: '#e8e0d2', hair: '#1f1712', coat: '#26374D', extra: bag('#8a6a52') },
  { top: '#d9a441', leg: '#34465e', hair: '#30231b', hijab: '#26374D', extra: bag('#9c4a57') },
  { top: '#26374D', leg: '#536D82', hair: '#777', back: '#3d6b5a' },
];
const person = (p, i) => `<svg viewBox="0 0 110 168">
 <g class="leg b"><path d="M50 112 47 158" stroke="${p.leg}" stroke-width="11" stroke-linecap="round" filter="brightness(.8)"/><path d="M45 162h12" stroke="#111a29" stroke-width="7" stroke-linecap="round"/></g>
 <g class="leg"><path d="M50 112 53 158" stroke="${p.leg}" stroke-width="12" stroke-linecap="round"/><path d="M51 162h13" stroke="#111a29" stroke-width="7" stroke-linecap="round"/></g>
 <g class="body">${p.back ? `<rect x="24" y="60" width="22" height="42" rx="10" fill="${p.back}"/>` : ''}
 <path d="M36 70q2-16 15-16t15 17l-2 ${p.coat ? 66 : 46}H38z" fill="${p.coat || p.top}"/>
 ${p.hijab ? `<path d="M34 36c0-26 36-26 36 0l3 36H36z" fill="${p.hijab}"/>` : ''}
 <rect x="47" y="44" width="9" height="13" fill="${skin[i % 5]}"/><circle cx="52" cy="34" r="14" fill="${skin[i % 5]}"/>
 ${p.hijab ? '' : `<path d="M37 36c-2-24 31-24 30-4-9 0-17-4-20-9-2 7-4 11-10 13z" fill="${p.hair}"/>`}
 ${p.cap ? `<path d="M38 27q14-20 28 0h10v5H38z" fill="${p.cap}"/>` : ''}
 <circle cx="59" cy="34" r="1.8" fill="#111a29"/><path d="M57 41q4 2 7-1" stroke="#111a29" stroke-width="1.4" fill="none"/>
 ${p.dupatta ? `<path d="M40 58q18 14 26 4l-4 12-14 4-14 40-6-4z" fill="${p.dupatta}"/>` : ''}
 <g class="arm"><path d="M50 66 ${p.extra ? '66 92 76 96' : '54 100'}" stroke="${p.coat || p.top}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="brightness(.88)"/><circle cx="${p.extra ? 76 : 54}" cy="${p.extra ? 96 : 102}" r="4.5" fill="${skin[i % 5]}"/></g></g>
 ${p.extra || ''}</svg>`;
const sceneEl = $('#scene');
const pax = people.map((p, i) => { const el = document.createElement('div'); el.className = 'pax'; el.style.setProperty('--i', i); el.style.animationDelay = `${i * 2}s`; el.innerHTML = person(p, i); sceneEl.append(el); return el; });
// plane park ho jaye to hi log aana shuru hon
function boarding(g) {
  sceneEl.classList.remove('boarding');
  if (!g) return;
  const h = (g.door.y - g.top.y) ? Math.abs(g.top.y - g.door.y) * 1.35 : 70, w = h * 110 / 168;
  const set = (k, v) => sceneEl.style.setProperty(k, v + 'px');
  set('--pw', w); set('--pb', g.ground - h * 6 / 168);
  set('--foot', g.foot.x - w / 2); set('--door', g.door.x - w / 2); set('--rise', -(g.door.y - g.ground));
  set('--ground', g.ground);
  void sceneEl.offsetWidth; sceneEl.classList.add('boarding');
}
