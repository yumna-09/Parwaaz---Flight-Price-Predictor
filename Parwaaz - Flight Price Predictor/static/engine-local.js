// Same trained model (model.py), exported by build.py and evaluated in the browser.
const P = window.PARWAAZ, O = P.meta.options;
export function predict(q) {
  const x = [];
  P.catCols.forEach((col, i) => P.cats[i].forEach(v => x.push(String(q[col]) === v ? 1 : 0)));
  x.push(+q.duration, +q.days_left);
  let sum = P.base;
  for (const t of P.trees) { let n = t[0]; while (n.length > 1) n = t[x[n[0]] <= n[1] ? n[2] : n[3]]; sum += n[0]; }
  return sum;
}
export async function api(url, options) {
  if (url === '/api/meta') return P.meta;
  if (url.startsWith('/api/budget')) {
    const a = new URLSearchParams(url.split('?')[1]), home = a.get('home'), limit = +a.get('budget'), days = +a.get('days');
    if (!O.source_city.includes(home) || !(days >= 1 && days <= P.meta.maxDays)) throw new Error('City, budget aur days sahi likhein.');
    const best = {};
    P.combos.filter(c => c.source_city === home).forEach(c => {
      const price = Math.round(predict({ ...c, stops: 'zero', class: 'Economy', days_left: days }));
      if (!best[c.destination_city] || price < best[c.destination_city].price) best[c.destination_city] = { ...c, price };
    });
    const top = Object.values(best).sort((m, n) => m.price - n.price);
    return { rows: top.filter(r => r.price <= limit), cheapest: top[0]?.price ?? null };
  }
  const data = JSON.parse(options.body), q = {};
  for (const k in O) { if (!O[k].includes(data[k])) throw new Error('Form mein koi value ghalat hai.'); q[k] = data[k]; }
  if (q.source_city === q.destination_city) throw new Error('Do alag shehar chunein.');
  q.days_left = Math.trunc(+data.days_left);
  const pax = Math.trunc(+(data.passengers || 1)), route = `${q.source_city}|${q.destination_city}`;
  if (!(q.days_left >= 1 && q.days_left <= P.meta.maxDays && pax >= 1 && pax <= 9)) throw new Error('Days ya passengers range se bahar hain.');
  q.duration = data.duration ? +data.duration : P.durRouteStops[`${route}|${q.stops}`] ?? P.durRoute[route] ?? P.durStops[q.stops] ?? P.durAll;
  if (!(q.duration >= .5 && q.duration <= 50)) throw new Error('Duration 0.5 se 50 ghante ke darmiyan rakhein.');
  const price = predict(q);
  const future = Array.from({ length: q.days_left }, (_, i) => predict({ ...q, days_left: i + 1 }));
  const airlines = O.airline.map(name => ({ name, value: Math.round(predict({ ...q, airline: name })) })).sort((a, b) => a.value - b.value);
  const slots = O.departure_time.map(name => ({ name, value: Math.round(predict({ ...q, departure_time: name })) }));
  const low = Math.min(...future), avg = P.routeAvg[`${route}|${q.class}`];
  return { query: q, passengers: pax, price: Math.round(price), total: Math.round(price) * pax, low: Math.round(price * P.band[0]), high: Math.round(price * P.band[1]),
    future: future.map(Math.round), bestDay: future.indexOf(low) + 1, saving: Math.round(Math.max(price - low, 0)), airlines, slots, routeAverage: avg == null ? null : Math.round(avg) };
}
