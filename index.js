// Official bulletins. Only explicit per-feature states are accepted.
function record(rows, kind, name, value) {
  if (!name || ![0, 1].includes(value)) return;
  rows.push({ kind, name, open: value === 1 });
}
async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(7500),
    cache: 'no-store',
  });
  if (!response.ok) throw Error('Bollettino non disponibile');
  return response;
}
async function colere(rows) {
  await Promise.allSettled(
    ['0001', '0002'].map(async (msgType) => {
      const r = await request('https://app.itclr.it/api4web.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msgType }),
      });
      for (const item of (await r.json()).dataset) {
        const row = JSON.parse(item.jsonrow);
        record(rows, msgType === '0001' ? 'lift' : 'run', row.name, row.status);
      }
    }),
  );
}
async function pora(rows) {
  const html = await (
    await request('https://www.montepora.com/impianti/')
  ).text();
  for (const tr of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = Array.from(
      tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
      (m) => m[1].replace(/<[^>]+>/g, '').trim(),
    );
    const state = cells.at(-1)?.toLowerCase();
    if (!['aperto', 'chiuso'].includes(state) || ![3, 4].includes(cells.length))
      continue;
    record(
      rows,
      cells.length === 3 ? 'lift' : 'run',
      cells[1],
      state === 'aperto' ? 1 : 0,
    );
  }
}
// Entries expire automatically. Keys must correspond to mapped OSM features.
const overrides = { colere: {}, pora: {}, foppolo: {} };
export default {
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const match = path.match(/^\/api\/openings\/(colere|foppolo|pora)$/);
    if (match) {
      const id = match[1],
        rows = [];
      try {
        await { colere, pora }[id]?.(rows);
      } catch {}
      return Response.json(
        { rows, overrides: overrides[id], checked: Date.now() },
        { headers: { 'cache-control': 'no-store' } },
      );
    }
    const key = path === '/' ? '/index.html' : path;
    if (!Object.hasOwn(assets, key))
      return new Response('Not found', { status: 404 });
    const [mime, bytes] = assets[key];
    return new Response(
      Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)),
      {
        headers: {
          'Content-Type': mime,
          'Cache-Control': 'public,max-age=0,must-revalidate',
        },
      },
    );
  },
};
