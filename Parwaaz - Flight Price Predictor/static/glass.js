// Clear liquid glass: rangeen backdrop + kinaron par refraction (lens effect).
const root = document.documentElement;

/* ---------- backdrop: glass ke peeche detail ho tabhi sheesha nazar aata hai ---------- */
const bg = document.createElement('canvas');
bg.id = 'backdrop'; bg.setAttribute('aria-hidden', 'true'); document.body.prepend(bg);
const SKY = {
  sunrise: ['#a9b8e0', '#f4c3c0', '#ffe0ae', '#fff1c9', '#fff4ee'],
  morning: ['#7fb2e0', '#c4ddf0', '#eef4f7', '#fff3c4', '#ffffff'],
  sunset: ['#2b2f5e', '#8c4a78', '#f08a5d', '#ffd08a', '#ffb7a0'],
  night: ['#050b1c', '#12234a', '#253b63', '#e8efff', '#7f93c4'],
};
function paint() {
  const t = root.dataset.theme, [a, b, c, sun, cloud] = SKY[t] || SKY.morning;
  const W = bg.width = innerWidth, H = bg.height = Math.max(innerHeight, bg.clientHeight), g = bg.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, W * .3, H);
  sky.addColorStop(0, a); sky.addColorStop(.55, b); sky.addColorStop(1, c);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const dot = (x, y, r, col, al = 1) => { g.globalAlpha = al; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
  const r = Math.min(W, H) * .11;
  dot(W * .82, H * .2, r * 1.8, sun, .2); dot(W * .82, H * .2, r, sun, .95);
  if (t === 'night') for (let i = 0; i < 160; i++) dot(rnd() * W, rnd() * H * .7, rnd() * 1.6 + .3, '#fff', .8);
  // baadal
  for (let i = 0; i < 9; i++) {
    const x = rnd() * W, y = H * (.12 + rnd() * .85), s = 30 + rnd() * 60;
    g.filter = 'blur(3px)';
    for (let j = 0; j < 9; j++) dot(x + (j - 4) * s * .55, y - rnd() * s * .5, s * (.45 + rnd() * .5), cloud, t === 'night' ? .14 : .32);
    g.filter = 'none';
  }
  // flight routes: saaf lakeerein, jo glass ke kinare par mudti dikhti hain
  g.strokeStyle = t === 'night' || t === 'sunset' ? '#ffffff80' : '#26374d66';
  g.lineWidth = 2; g.setLineDash([10, 9]);
  for (let i = 0; i < 5; i++) {
    const y = H * (.15 + i * .19), x2 = W * (.55 + rnd() * .4);
    g.beginPath(); g.moveTo(-20, y + 80); g.quadraticCurveTo(x2 * .5, y - 160, x2, y); g.stroke();
    dot(x2, y, 6, sun);
  }
  g.setLineDash([]);
  // shehar ki raushniyan
  for (let i = 0; i < 70; i++) dot(rnd() * W, H * (.86 + rnd() * .14), 2 + rnd() * 5, i % 3 ? sun : cloud, .55);
}
paint();
new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(paint, 200); });

/* ---------- chatbot: header, close button, suggestions ---------- */
const chat = document.querySelector('#chat');
if (chat) {
  chat.querySelector('h3').outerHTML = `<div class="chat-head">${document.querySelector('.brand .mark').outerHTML}<div><h3>Parwaaz assistant</h3><small>Routes aur fares ke baare mein poochein</small></div><button type="button" aria-label="Close chat"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  const form = chat.querySelector('#ask'), chips = document.createElement('div');
  chips.className = 'chips';
  // route suggestions data ke asli shehron se banti hain
  const fillChips = () => {
    const c = [...document.querySelectorAll('#ret select[name=a] option')].map(o => o.value);
    chips.innerHTML = [c.length > 1 && `${c[0]} to ${c[1]}`, c.length > 2 && `${c[1]} to ${c[2]}`, 'How do I use this?'].filter(Boolean).map(q => `<button type="button">${q}</button>`).join('');
  };
  fillChips(); document.querySelector('#chatBtn').addEventListener('click', fillChips);
  form.before(chips);
  chips.onclick = e => { if (e.target.tagName === 'BUTTON') { form.elements.q.value = e.target.textContent; form.requestSubmit(); } };
  chat.querySelector('.chat-head button').onclick = () => document.querySelector('#chatBtn').click();
}

/* ---------- refraction: sirf Chromium (Chrome, Edge) backdrop-filter mein SVG filter chalata hai ---------- */
if (/Chrome\//.test(navigator.userAgent) && matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-transparency: reduce)').matches) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute'; document.body.append(svg);
  const filters = new Map();
  function lens(w, h, radius) {
    const key = `${w}-${h}-${radius}`;
    if (filters.has(key)) return filters.get(key);
    const k = Math.min(1, 320 / Math.max(w, h)), cw = Math.max(2, Math.round(w * k)), ch = Math.max(2, Math.round(h * k));
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d'), img = g.createImageData(cw, ch), R = Math.min(radius, w / 2, h / 2), bezel = Math.min(38, w / 4, h / 2.1);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const px = (x + .5) / k - w / 2, py = (y + .5) / k - h / 2;
      const qx = Math.abs(px) - (w / 2 - R), qy = Math.abs(py) - (h / 2 - R);
      let nx = 0, ny = 0, inside;
      if (qx > 0 && qy > 0) { const d = Math.hypot(qx, qy) || 1; inside = R - d; nx = qx / d; ny = qy / d; }
      else if (qx > qy) { inside = R - qx; nx = 1; }
      else { inside = R - qy; ny = 1; }
      const m = Math.pow(1 - Math.min(Math.max(inside / bezel, 0), 1), 2), i = (y * cw + x) * 4;
      img.data[i] = 128 - 127 * m * nx * Math.sign(px);
      img.data[i + 1] = 128 - 127 * m * ny * Math.sign(py);
      img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const id = 'lg' + filters.size, f = document.createElementNS(NS, 'filter');
    Object.entries({ id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }).forEach(([n, v]) => f.setAttribute(n, v));
    f.innerHTML = `<feImage href="${cv.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${Math.round(bezel * 2.7)}" xChannelSelector="R" yChannelSelector="G"/>`;
    svg.append(f); filters.set(key, id);
    return id;
  }
  const ro = new ResizeObserver(entries => entries.forEach(({ target: el }) => {
    const w = el.offsetWidth, h = el.offsetHeight;
    // bohot bari cards par refraction nahi, warna scroll bhaari ho jata hai
    if (!w || !h || w * h > 700000) { el.style.backdropFilter = ''; return; }
    const id = lens(w, h, Math.round(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0));
    const blur = el.id === 'chat' || el.id === 'tour' ? 8 : el.id === 'pass' ? 8 : .6;
    el.style.backdropFilter = `url(#${id}) blur(${blur}px) saturate(1.5) brightness(1.03)`;
  }));
  const PICK = '.card,.glass,.btn,#chat,.pass';
  const watch = n => { if (n.matches?.(PICK)) ro.observe(n); n.querySelectorAll?.(PICK).forEach(x => ro.observe(x)); };
  watch(document.body);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(watch))).observe(document.body, { childList: true, subtree: true });
}
