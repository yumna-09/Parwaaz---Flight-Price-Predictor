export async function api(url, options) {
  const r = await fetch(url, options).catch(() => { throw new Error('Server se connection nahi hua. server.py chala kar dekhein.'); });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Kuch masla hua. Dobara try karein.');
  return data;
}
