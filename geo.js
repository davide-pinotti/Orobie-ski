export const resorts = {
  colere: {
    name: 'Infinite Mountain',
    bbox: [45.961, 10.031, 45.993, 10.089],
    anchor: [45.9766124, 10.0738398],
  },
  foppolo: {
    name: 'Brembo Ski',
    bbox: [46.025, 9.748, 46.051, 9.794],
    anchor: [46.0446482, 9.7683819],
  },
  pora: {
    name: 'Monte Pora',
    bbox: [45.87, 10.075, 45.905, 10.12],
    anchor: [45.8862177, 10.0927833],
  },
};
const lifts = {
  gondola: 'Cabinovia',
  chair_lift: 'Seggiovia',
  mixed_lift: 'Telemix',
  magic_carpet: 'Tappeto',
  drag_lift: 'Skilift',
  platter: 'Skilift',
  t_bar: 'Skilift',
  j_bar: 'Skilift',
  rope_tow: 'Manovia',
  cable_car: 'Funivia',
};
export function query(ids) {
  const parts = ids.map((id) => {
    const b = '(' + resorts[id].bbox.join(',') + ');';
    return [
      'way["piste:type"="downhill"]',
      'rel["route"="piste"]["piste:type"="downhill"]',
      'way["aerialway"]',
      'nwr["tourism"="alpine_hut"]',
      'nwr["amenity"~"^(restaurant|shelter)$"]',
    ]
      .map((s) => s + b)
      .join('');
  });
  return '[out:json][timeout:16];(' + parts.join('') + ');out geom;';
}
export function extract(elements, id) {
  const [south, west, north, east] = resorts[id].bbox;
  const inside = ([y, x]) => x >= west && x <= east && y >= south && y <= north;
  const names = new Map();
  for (const relation of elements) {
    const t = relation.tags;
    if (
      relation.type !== 'relation' ||
      t?.route !== 'piste' ||
      t['piste:type'] !== 'downhill'
    )
      continue;
    const name = t['piste:name'] || t.name;
    if (!name) continue;
    for (const m of relation.members || []) {
      if (m.type !== 'way') continue;
      if (!names.has(m.ref)) names.set(m.ref, new Set());
      names.get(m.ref).add(name);
    }
  }
  const rows = [];
  for (const e of elements) {
    const t = e.tags || {};
    const lift = Object.hasOwn(lifts, t.aerialway);
    const run =
      e.type === 'way' && t['piste:type'] === 'downhill' && t.area !== 'yes';
    const hut =
      t.tourism === 'alpine_hut' ||
      ['restaurant', 'shelter'].includes(t.amenity);
    if (
      (!lift && !run && !hut) ||
      t.access === 'private' ||
      /^Funivia ENEL/.test(t.name || '')
    )
      continue;
    const nodes = e.geometry ||
      e.members?.flatMap((m) => m.geometry || []) || [e];
    if (
      !nodes.length ||
      nodes.some((n) => !Number.isFinite(n?.lat) || !Number.isFinite(n.lon))
    )
      continue;
    let points = nodes.map((n) => [n.lat, n.lon]);
    if (!points.some(inside)) continue;
    if (hut) {
      if (!t.name) continue;
      if (points.length > 1) {
        const ys = points.map((p) => p[0]),
          xs = points.map((p) => p[1]);
        points = [
          [
            (Math.min(...ys) + Math.max(...ys)) / 2,
            (Math.min(...xs) + Math.max(...xs)) / 2,
          ],
        ];
      }
    } else if (points.length < 2) continue;
    rows.push({
      key: e.type + '/' + e.id,
      kind: hut ? 'hut' : lift ? 'lift' : 'run',
      name:
        t.name ||
        t['piste:name'] ||
        (run && names.get(e.id)?.size === 1 ? [...names.get(e.id)][0] : '') ||
        t['name:it'] ||
        t.alt_name ||
        t.ref ||
        t['piste:ref'] ||
        '',
      type: hut
        ? t.tourism === 'alpine_hut'
          ? 'Rifugio'
          : t.amenity === 'restaurant'
            ? 'Ristoro'
            : 'Riparo'
        : lift
          ? lifts[t.aerialway]
          : t['piste:difficulty'] || '',
      points,
      area: t.area === 'yes',
    });
  }
  return rows;
}
