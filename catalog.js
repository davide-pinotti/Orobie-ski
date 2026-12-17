// Planar distances are used only for labels, never to change the OSM geometry.
function distance([lat, lon], [y, x]) {
  return Math.hypot(
    (lat - y) * 111195,
    (lon - x) * 111195 * Math.cos((lat * Math.PI) / 180),
  );
}
function length(points) {
  return points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
}
export function catalog(rows) {
  const groups = new Map(),
    seen = new Set();
  const landmarks = rows
    .filter((f) => f.name && f.kind !== 'run')
    .flatMap((f) =>
      [f.points[0], f.points.at(-1)].map((p) => ({ p, name: f.name })),
    );
  const items = [];
  for (const raw of rows) {
    if (raw.kind === 'run' && raw.area) continue;
    const name = raw.name.trim().replace(/^Pista\s+/i, '');
    const points = raw.points;
    const fingerprint =
      raw.kind +
      ':' +
      [points.join(';'), points.slice().reverse().join(';')].sort()[0];
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    const item = { ...raw, name, meters: length(points) };
    const key =
      raw.kind === 'run' && name ? 'run:' + name.toLowerCase() : raw.key;
    if (!name) {
      const center = points[Math.floor(points.length / 2)];
      const nearest = landmarks.reduce(
        (best, l) =>
          !best || distance(center, l.p) < distance(center, best.p) ? l : best,
        null,
      );
      const area = nearest ? 'Zona ' + nearest.name : 'Tratto';
      item.label = area + ' · ' + Math.max(1, Math.round(item.meters)) + ' m';
    }
    if (!groups.has(key)) groups.set(key, { parts: [], key: raw.key });
    const group = groups.get(key);
    item.choice = group.key;
    group.parts.push(item);
    if (!group.main || group.main.meters < item.meters) group.main = item;
    items.push(item);
  }
  const choices = [...groups.values()];
  const labels = new Map();
  for (const group of choices) {
    const f = group.main;
    if (!f.label) continue;
    const key = f.kind + f.label;
    const n = (labels.get(key) || 0) + 1;
    labels.set(key, n);
    if (n > 1) f.label += ' (' + n + ')';
  }
  return { choices, items };
}
