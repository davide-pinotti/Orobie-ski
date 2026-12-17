import './leaflet.js';
import { catalog } from './catalog.js';
import { resorts, query, extract } from './geo.js';
const L = window.L;
const ids = Object.keys(resorts);
const grades = {
  novice: ['blu', '#2563eb'],
  easy: ['blu', '#2563eb'],
  intermediate: ['rossa', '#dc2626'],
  advanced: ['nera', '#18181b'],
  expert: ['nera', '#18181b'],
};
const normal = (name) =>
  name
    .toLowerCase()
    .replace(/^(pista |seggiovia |skilift |tapis roulant )/, '')
    .replace('corne gemelle', 'corna gemelle')
    .replace(/[^a-z0-9]/g, '');
const type = (f) =>
  f.kind !== 'run'
    ? f.type
    : 'Pista ' + (grades[f.type]?.[0] || 'non classificata');
const title = (f) => f.name || f.label;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s) => document.querySelector(s);
const url = (file) => new URL(file, import.meta.url);
const clock = (t) =>
  new Date(t).toLocaleTimeString('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  });
async function json(path, signal) {
  const r = await fetch(path, { signal, cache: 'no-store' });
  if (!r.ok) throw Error('Fonte non disponibile');
  return r.json();
}
function statusFor(f, report) {
  if (!report || Date.now() - report.checked > 15 * 60000) return;
  const entry = report.overrides?.[f.key];
  if (
    entry &&
    Date.parse(entry.until) > Date.now() &&
    typeof entry.open === 'boolean'
  )
    return entry.open;
  if (!f.name) return;
  const matches = report.rows.filter(
    (row) => row.kind === f.kind && normal(row.name) === normal(f.name),
  );
  if (matches.length && matches.every((m) => m.open === matches[0].open))
    return matches[0].open;
}
function popup(f, report, source) {
  const div = document.createElement('div'),
    state = statusFor(f, report);
  function line(tag, txt) {
    const el = document.createElement(tag);
    el.textContent = txt;
    div.append(el);
    return el;
  }
  line('strong', title(f));
  line('div', type(f));
  line(
    'span',
    state === true ? 'Aperto' : state === false ? 'Chiuso' : 'In aggiornamento',
  ).className =
    'map-badge ' + (state === true ? 'open' : state === false ? 'closed' : '');
  line(
    'small',
    state === undefined
      ? 'Stato non confermato'
      : 'Bollettino consultato alle ' + clock(report.checked),
  );
  const link = line(
    'a',
    f.kind === 'hut' ? 'Scheda OpenStreetMap' : 'Verifica sul sito ufficiale',
  );
  link.href =
    f.kind === 'hut' ? 'https://www.openstreetmap.org/' + f.key : source;
  link.target = '_blank';
  link.rel = 'noopener';
  return div;
}
export function mount(stations, index, choose, force) {
  let id = stations[index].id,
    controller,
    loading = false,
    selected,
    detail;
  const data = {},
    reports = {},
    sources = {},
    layers = new Map(),
    choicesByKey = new Map(),
    list = $('#map-list');
  const map = L.map('atlas', {
    zoomControl: false,
    preferCanvas: true,
    zoomSnap: 0.25,
    minZoom: 8,
    maxZoom: 18,
    scrollWheelZoom: false,
    fadeAnimation: false,
  });
  map.attributionControl.setPrefix(false);
  const group = L.layerGroup().addTo(map);
  L.control
    .zoom({
      position: 'topright',
      zoomInTitle: 'Avvicina',
      zoomOutTitle: 'Allontana',
    })
    .addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
    updateWhenIdle: true,
    keepBuffer: 1,
  }).addTo(map);
  const hut = L.divIcon({
    className: 'map-hut',
    iconSize: [29, 29],
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.3"><path d="M2 12 12 3l10 9M5 10v11h14V10M10 21v-7h4v7"/></svg>',
  });
  const source = () => stations.find((r) => r.id === id).pistes;
  function info() {
    const hasStatus = reports[id]?.rows.length;
    $('#map-feedback').textContent = [
      resorts[id].name,
      sources[id] || 'Caricamento…',
      loading
        ? 'Aggiornamento in corso…'
        : hasStatus
          ? 'Bollettino consultato alle ' + clock(reports[id].checked)
          : 'Aperture non confermate',
    ].join(' · ');
    $('#map-source').href = source();
    $('#map-source').textContent =
      id === 'foppolo' ? 'Sito del gestore' : 'Bollettino ufficiale';
  }
  function fit(animated) {
    const lines = (data[id] || []).flatMap((f) => f.points);
    if (!lines.length || !$('#atlas').clientWidth) {
      map.setView(resorts[id].anchor, 14);
      return;
    }
    const bounds = L.latLngBounds(lines),
      opts = {
        paddingTopLeft: [20, 24],
        paddingBottomRight: [54, 32],
        maxZoom: 15,
      };
    map.stop();
    if (animated && !reduced.matches)
      map.flyToBounds(bounds, { ...opts, duration: 0.85 });
    else map.fitBounds(bounds, { ...opts, animate: false });
  }
  function show(f, pos) {
    detail = L.popup({
      maxWidth: 225,
      autoPanPaddingTopLeft: [12, 18],
      autoPanPaddingBottomRight: [54, 15],
    })
      .setLatLng(pos)
      .setContent(popup(f, reports[id], source()))
      .openOn(map);
    selected = f;
    list.value = f.choice;
  }
  map.on('popupclose', () => {
    selected = null;
    list.value = '';
  });
  function draw() {
    const previous = selected?.key,
      position = detail?.getLatLng();
    map.closePopup();
    group.clearLayers();
    layers.clear();
    choicesByKey.clear();
    const { items: rows, choices } = catalog(data[id] || []);
    list.replaceChildren(
      new Option('Scegli una pista, un impianto o un rifugio', ''),
    );
    for (const kind of ['run', 'lift', 'hut']) {
      const options = document.createElement('optgroup');
      options.label = {
        run: 'Piste',
        lift: 'Impianti',
        hut: 'Rifugi e ristori',
      }[kind];
      for (const f of rows
        .filter((f) => f.kind === kind)
        .sort((a, b) => a.name.localeCompare(b.name, 'it'))) {
        const click = (e) => show(f, e.latlng);
        const add = (layer) => layer.addTo(group).on('click', click);
        let point = f.points[Math.floor(f.points.length / 2)];
        if (kind === 'hut')
          add(L.marker(point, { icon: hut, title: title(f), alt: title(f) }));
        else {
          const lift = kind === 'lift',
            color = lift ? '#633990' : grades[f.type]?.[1] || '#657783';
          const line = f.area ? L.polygon : L.polyline;
          const common = { smoothFactor: 0, fillOpacity: 0.15 };
          line(f.points, {
            ...common,
            color: 'white',
            weight: lift ? 5 : 7,
            opacity: 0.85,
            interactive: false,
          }).addTo(group);
          add(
            line(f.points, {
              ...common,
              color,
              weight: lift ? 3 : 4.5,
              dashArray: lift ? '6 6' : null,
            }),
          );
          if (lift) {
            point = f.points[0];
            for (const p of [point, f.points.at(-1)])
              add(
                L.circleMarker(p, {
                  radius: 5,
                  color: 'white',
                  weight: 2,
                  fillColor: color,
                  fillOpacity: 1,
                }),
              );
          }
        }
        layers.set(f.key, { f, point });
      }
      const sections = kind === 'run' ? [true, false] : [true];
      for (const named of sections) {
        const section = named ? options : document.createElement('optgroup');
        if (!named) section.label = 'Altri tratti per zona e lunghezza';
        const records = choices.filter(
          ({ main: f }) =>
            f.kind === kind && (kind !== 'run' || !!f.name === named),
        );
        records.sort((a, b) =>
          title(a.main).localeCompare(title(b.main), 'it', { numeric: true }),
        );
        for (const record of records) {
          choicesByKey.set(record.key, record);
          const types = [...new Set(record.parts.map(type))].join(' / ');
          section.append(
            new Option(title(record.main) + ' · ' + types, record.key),
          );
        }
        if (records.length) list.append(section);
      }
    }
    if (previous && layers.has(previous))
      show(layers.get(previous).f, position);
    info();
  }
  list.onchange = () => {
    const record = choicesByKey.get(list.value);
    const item = record && layers.get(record.main.key);
    if (!item) {
      map.closePopup();
      return;
    }
    map.stop();
    if (item.f.kind === 'hut') map.setView(item.point, 16, { animate: false });
    else
      map.fitBounds(
        record.parts.flatMap((p) => p.points),
        {
          paddingTopLeft: [25, 80],
          paddingBottomRight: [50, 35],
          maxZoom: 17,
          animate: false,
        },
      );
    show(item.f, item.point);
  };
  function select(next, animate = true) {
    if (id === next && animate) return fit(true);
    id = next;
    map.closePopup();
    document
      .querySelectorAll('[data-place]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.place === id));
    fit(animate);
    draw();
  }
  document.querySelectorAll('[data-place]').forEach(
    (b) =>
      (b.onclick = () => {
        const next = b.dataset.place;
        select(next);
        choose(stations.findIndex((s) => s.id === next));
      }),
  );
  $('#recenter').onclick = () => fit(true);
  let lastWidth = $('#atlas').clientWidth;
  new ResizeObserver(() => {
    const width = $('#atlas').clientWidth;
    if (width) {
      map.invalidateSize({ pan: false });
      if (!lastWidth) fit(false);
    }
    lastWidth = width;
  }).observe($('#atlas'));
  function cacheKey(key) {
    return 'orobie-osm-v2-' + key;
  }
  async function update(forced) {
    controller?.abort();
    const request = (controller = new AbortController()),
      signal = request.signal;
    const timer = setTimeout(() => request.abort(), 12500);
    loading = true;
    info();
    if (selected) detail?.setContent(popup(selected, null, source()));
    const needed = ids.filter(
      (key) => forced || !sources[key]?.startsWith('OSM in sessione'),
    );
    const jobs = ids.map(async (key) => {
      reports[key] = null;
      const result = await json('/api/openings/' + key, signal);
      if (!signal.aborted) {
        reports[key] = result;
        if (key === id) {
          info();
          if (selected) detail?.setContent(popup(selected, result, source()));
        }
      }
    });
    if (needed.length)
      jobs.push(
        (async () => {
          const result = await json(
            'https://overpass-api.de/api/interpreter?data=' +
              encodeURIComponent(query(needed)),
            signal,
          );
          if (result.remark || !result.elements || signal.aborted) return;
          for (const key of needed) {
            const rows = extract(result.elements, key);
            if (
              !rows.some((f) => f.kind === 'run') ||
              !rows.some((f) => f.kind === 'lift')
            )
              continue;
            data[key] = rows;
            sources[key] = 'OSM · ' + clock(Date.now());
            try {
              sessionStorage.setItem(
                cacheKey(key),
                JSON.stringify({ rows, time: Date.now() }),
              );
            } catch {}
          }
        })(),
      );
    await Promise.allSettled(jobs);
    clearTimeout(timer);
    if (controller !== request) return;
    loading = false;
    draw();
  }
  map.setView(resorts[id].anchor, 14);
  select(id, false);
  const ready = Promise.all(
    ids.map(async (key) => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(cacheKey(key)));
        if (saved?.rows?.length && Date.now() - saved.time < 3600000) {
          data[key] = saved.rows;
          sources[key] = 'OSM in sessione · ' + clock(saved.time);
          return;
        }
      } catch {}
      try {
        data[key] = await json(url(key + '.json'));
        sources[key] = 'Estratto OSM · 17 dic 2026';
      } catch {
        sources[key] = 'Tracciati non disponibili';
      }
    }),
  ).then(() => {
    select(id, false);
  });
  ready.then(() => update(force));
  return {
    select: (next) => {
      if (next !== id) select(next);
    },
    refresh: () => ready.then(() => update(true)),
  };
}
