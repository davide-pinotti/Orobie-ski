const $ = selector => document.querySelector(selector);
const pages = ['home', 'confronto', 'grafici', 'modelli'];
const metrics = {
  temp: ['Temperatura media', ' °C', reading => Number.isFinite(reading.min) && Number.isFinite(reading.max) ? (reading.min + reading.max) / 2 : null],
  rain: ['Precipitazioni', ' mm', reading => reading.rain],
  prob: ['Probabilità di precipitazioni', '%', reading => reading.prob],
  snow: ['Neve fresca', ' cm', reading => reading.snow],
  depth: ['Neve al suolo', ' cm', reading => reading.depth],
  wind: ['Vento massimo', ' km/h', reading => reading.wind],
  gust: ['Raffiche', ' km/h', reading => reading.gust]
};
const state = {
  page: '', resort: 0, level: 'top', day: today(), hourDay: 0, metric: 'temp', forecast: {},
  updated: {}, models: {}, pending: new Set(), loading: false
};

try {
  const saved = JSON.parse(localStorage.getItem(CACHE_KEY));
  for (const level of ['top', 'valley']) {
    if (saved?.forecast?.[level]?.length === RESORTS.length && saved.forecast[level].some(point => point.daily?.time?.includes(today()))) {
      state.forecast[level] = saved.forecast[level];
      state.updated[level] = saved.updated?.[level] || 0;
    }
  }
  const station = RESORTS.findIndex(resort => resort.id === localStorage.getItem('meteoInQuota-station'));
  if (station >= 0) state.resort = station;
} catch {}

const dates = () => Array.from({ length: 9 }, (_, i) => dateAt(i));
const quotaLabel = () => state.level === 'top' ? 'Vetta' : 'Valle';
const activePoints = () => state.forecast[state.level] || [];
const activeReadings = date => RESORTS.map((_, i) => dailyReading(activePoints()[i], date));
const metricText = (reading, metric = state.metric) => unsigned(metrics[metric][2](reading), metrics[metric][1]);
const altitude = resort => unsigned(resort[state.level][2], ' m');
const readingRows = rows => `<dl class="readings">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const dateOptions = { weekday: 'short', day: 'numeric', month: 'short' };

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scrolling = () => reducedMotion.matches ? 'instant' : 'smooth';
function animate(element, className = 'enter') {
  if (!element || reducedMotion.matches) return;
  element.classList.remove(className);
  element.getBoundingClientRect();
  element.classList.add(className);
}

const cameraIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h4l2-2h4l2 2h4v13H4z"/><circle cx="12" cy="12" r="3"/></svg>';
const pisteIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 20 7-14 4 7 3-4 4 11H3Zm5-10 2 2 2-1"/></svg>';

const cameraArrow = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg>';
const photoLabels = { colere: 'Presolana', pora: 'Monte Pora dallo Scanapà', foppolo: 'Foppolo' };
let selectedHour;
let hourSource;
let mapModule;

function resortLinks(resort) {
  return `<a href="${resort.pistes}" target="_blank" rel="noopener noreferrer" aria-label="Piste e impianti · ${resort.name}">${pisteIcon}<span>Piste e impianti</span>${cameraArrow}</a>
    <a href="${resort.webcam}" target="_blank" rel="noopener noreferrer" aria-label="Webcam · ${resort.name}">${cameraIcon}<span>Webcam</span>${cameraArrow}</a>`;
}

function chooseStation(station) {
  if (!RESORTS[station] || state.resort === station) return;
  state.resort = station;
  mapModule?.then(api => api?.select(RESORTS[station].id));
  try { localStorage.setItem('meteoInQuota-station', RESORTS[station].id); } catch {}
  if (state.page !== 'home') return;
  render();
  animate($('.photo-copy'), 'photo-caption-in');
  animate($('#now'), 'data-in');
}

function syncHeroVisual(resort) {
  const photo = $('#scenery-photo');
  if (photo.dataset.station !== resort.id) {
    photo.dataset.station = resort.id;
    $('#scenery-mobile').srcset = 'scenery/' + resort.id + '-mobile.webp';
    photo.src = 'scenery/' + resort.id + '-main.webp';
    animate($('#scenery'), 'scenery-in');
  }
  $('#image-label').textContent = 'Foto storica · ' + photoLabels[resort.id];
}

function inspectHour(index) {
  const card = $('#hours').querySelector('[data-hour-index="' + Number(index) + '"]');
  const details = $('#hour-reading');
  if (!card || !hourSource) {
    details.hidden = true;
    return;
  }
  selectedHour = index;
  details.hidden = false;
  document.querySelectorAll('.hour').forEach(button => {
    button.setAttribute('aria-pressed', String(button === card));
    button.tabIndex = button === card ? 0 : -1;
  });
  $('#hour-jump').value = String(index);
  const hour = hourSource;
  const [condition, shape] = weather(hour.weather_code?.[index]);
  const time = hour.time[index].slice(11, 16);
  const items = [
    ['Temperatura', unsigned(hour.temperature_2m?.[index], ' °C')],
    ['Prob. precipitazioni', unsigned(hour.precipitation_probability?.[index], '%')],
    ['Precipitazioni', unsigned(hour.precipitation?.[index], ' mm')],
    ['Neve fresca', unsigned(hour.snowfall?.[index], ' cm')],
    ['Vento', unsigned(hour.wind_speed_10m?.[index], ' km/h')],
    ['Raffiche', unsigned(hour.wind_gusts_10m?.[index], ' km/h')]
  ];
  details.innerHTML = `<div class="hour-reading-title">${icon(shape === 'sun' && hour.is_day?.[index] === 0 ? 'moon' : shape, 32)}<div><strong>Ore ${time}</strong><span>${condition}</span></div></div>
    <dl class="hour-facts">${items.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function mountControls() {
  $('#station-switch').innerHTML = RESORTS.map((resort, i) => `<button type="button" class="station" data-station-index="${i}"><strong>${resort.name}</strong><small>${resort.area}</small></button>`).join('');
  $('#station-links').innerHTML = RESORTS.map(resort => `<article class="station-link-card" style="--station-color:${resort.color}"><h3>${resort.name}</h3>
    <div class="link-pair">${resortLinks(resort)}</div></article>`).join('');
  $('#compare-cards').onclick = event => {
    const link = event.target.closest('[data-open-resort]');
    if (link) {
      chooseStation(Number(link.dataset.openResort));
      state.hourDay = Math.max(0, dates().indexOf(state.day));
    }
  };
  const quota = '<button type="button" data-level="top">Vetta</button><button type="button" data-level="valley">Valle</button>';
  document.querySelector('[data-quota]').innerHTML = quota;
  document.querySelectorAll('[data-filters]').forEach(toolbar => {
    const metricField = toolbar.closest('#modelli, #confronto') ? `<label class="field">Variabile<select data-metric>${Object.entries(metrics).map(([id, [label]]) => `<option value="${id}">${label}</option>`).join('')}</select></label>` : '';
    toolbar.innerHTML = `<div class="quota" role="group" aria-label="Quota della previsione">${quota}</div><label class="field">Giorno<select data-day></select></label>${metricField}`;
  });
  document.querySelectorAll('[data-level]').forEach(button => button.onclick = () => {
    if (state.level === button.dataset.level) return;
    state.level = button.dataset.level;
    render();
    animate(button, 'feedback');
    if (state.page === 'modelli') loadModels();
  });
  document.querySelectorAll('[data-day]').forEach(select => select.onchange = () => selectDay(select.value));
  document.querySelectorAll('[data-metric]').forEach(select => select.onchange = () => {
    state.metric = select.value;
    render();
    if (state.page === 'confronto') animate($('.comparison-matrix .highlighted'), 'feedback');
  });
  document.querySelectorAll('[data-station-index]').forEach(button => button.onclick = () => chooseStation(Number(button.dataset.stationIndex)));
  $('#hour-days').innerHTML = Array.from({ length: 9 }, (_, i) => `<button type="button" data-hour-day="${i}"></button>`).join('');
  document.querySelectorAll('[data-hour-day]').forEach(button => button.onclick = () => {
    const day = Number(button.dataset.hourDay);
    if (day === state.hourDay) return;
    state.hourDay = day;
    renderHome();
    animate($('#hours'));
  });
  const hourScroll = direction => $('#hours').scrollBy({
    left: direction * Math.max(130, $('#hours').clientWidth * .72),
    behavior: scrolling()
  });
  $('#hours-back').onclick = () => hourScroll(-1);
  $('#hours-next').onclick = () => hourScroll(1);
  $('#hours').onscroll = syncHourArrows;
  $('#hour-jump').onchange = event => {
    const hours = $('#hours');
    const card = hours.querySelector('[data-hour-index="' + event.target.value + '"]');
    if (card) {
      inspectHour(Number(card.dataset.hourIndex));
      hours.scrollTo({ left: card.offsetLeft, behavior: scrolling() });
    }
  };
  $('#hours').onclick = event => {
    const button = event.target.closest('[data-hour-index]');
    if (!button) return;
    inspectHour(Number(button.dataset.hourIndex));
    animate($('#hour-reading'), 'data-in');
  };
  $('#hours').onkeydown = event => {
    const button = event.target.closest('[data-hour-index]');
    if (!button || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const target = event.key === 'ArrowLeft' ? button.previousElementSibling : button.nextElementSibling;
    if (!target) return;
    event.preventDefault();
    target.focus({preventScroll:true});
    inspectHour(Number(target.dataset.hourIndex));
    $('#hours').scrollTo({ left: target.offsetLeft, behavior: scrolling() });
  };
}

function syncControls() {
  const availableDates = dates();
  if (!availableDates.includes(state.day)) state.day = availableDates[0];
  const options = availableDates.map(date => `<option value="${date}">${dateLabel(date, dateOptions)}</option>`).join('');
  document.querySelectorAll('[data-day]').forEach(select => {
    if (select.dataset.today !== availableDates[0]) {
      select.innerHTML = options;
      select.dataset.today = availableDates[0];
    }
    select.value = state.day;
  });
  document.querySelectorAll('[data-level]').forEach(button => button.setAttribute('aria-pressed', button.dataset.level === state.level));
  document.querySelectorAll('[data-metric]').forEach(select => { select.value = state.metric; });
}

function syncHourArrows() {
  const hours = $('#hours');
  $('#hours-back').disabled = hours.scrollLeft < 2;
  $('#hours-next').disabled = hours.scrollLeft + hours.clientWidth >= hours.scrollWidth - 2;
}

function renderHome() {
  const resort = RESORTS[state.resort];
  const point = activePoints()[state.resort];
  const current = point?.current;
  const [condition, shape] = weather(current?.weather_code);
  const updated = state.updated[state.level];
  const freshToday = current?.time?.startsWith(today());
  $('#hero').dataset.station = resort.id;
  $('#hero-area').textContent = resort.area;
  $('#home-title').textContent = resort.name;
  $('#hero-altitude').textContent = altitude(resort);
  syncHeroVisual(resort);
  const links = $('#primary-links');
  if (links.dataset.station !== resort.id) {
    links.dataset.station = resort.id;
    links.innerHTML = resortLinks(resort);
  }
  document.querySelectorAll('[data-station-index]').forEach(button => button.setAttribute('aria-pressed', Number(button.dataset.stationIndex) === state.resort));
  const dayReading = dailyReading(point, today());
  $('#now').innerHTML = freshToday ? `<small>Condizioni stimate · ${current.time.slice(11, 16)}</small>
    <div class="now-reading"><strong>${unsigned(current.temperature_2m, '°')}</strong>${icon(shape === 'sun' && current.is_day === 0 ? 'moon' : shape, 48)}</div>
    <p class="condition-now">${condition}</p>
    <dl class="now-facts">
      <div><dt>Vento</dt><dd>${unsigned(current.wind_speed_10m, ' km/h')}</dd></div>
      <div><dt>Neve oggi</dt><dd>${unsigned(dayReading.snow, ' cm')}</dd></div>
      <div><dt>Neve al suolo</dt><dd>${unsigned(dayReading.depth, ' cm')}</dd></div>
    </dl>` : `<small>Meteo attuale</small><p class="now-empty">${state.loading ? 'Caricamento delle condizioni…' : 'Dati attuali non disponibili'}</p>`;
  const availableText = updated ? `${state.loading ? 'Ultimi dati disponibili · ' : state.errors?.has(state.level) ? 'Ultimi dati salvati · ' : 'Open-Meteo · '}${dateLabel(localDate.format(new Date(updated)), { day: 'numeric', month: 'short' })}, ore ${timeLabel(new Date(updated))}` : '';
  const status = $('#update-status');
  status.textContent = availableText || (state.loading ? 'Aggiornamento delle previsioni…' : 'Previsioni non disponibili. Usa Aggiorna per riprovare.');
  if (freshToday && !performance.getEntriesByName('meteo-visible').length) performance.mark('meteo-visible');
  const hourDate = dateAt(state.hourDay);
  document.querySelectorAll('[data-hour-day]').forEach(button => {
    const i = Number(button.dataset.hourDay);
    button.textContent = i === 0 ? 'Oggi' : i === 1 ? 'Domani' : dateLabel(dateAt(i), dateOptions);
    button.setAttribute('aria-pressed', i === state.hourDay);
  });
  const hour = point?.hourly;
  hourSource = hour;
  const cards = [];
  const jumpOptions = [];
  const firstHour = today() + 'T' + timeLabel(new Date()).slice(0, 2);
  hour?.time?.forEach((time, i) => {
    if (!time.startsWith(hourDate) || (state.hourDay === 0 && time.slice(0, 13) < firstHour)) return;
    const [label, glyph] = weather(hour.weather_code?.[i]);
    const labelTime = time.slice(11, 16);
    jumpOptions.push(`<option value="${i}">${labelTime}</option>`);
    const warning = label === 'Pioggia gelata' || label === 'Temporale';
    cards.push(`<button type="button" class="hour" data-hour-index="${i}" aria-pressed="false"><time datetime="${time}">${labelTime}</time>
      ${icon(glyph === 'sun' && hour.is_day?.[i] === 0 ? 'moon' : glyph)}
      <strong>${unsigned(hour.temperature_2m?.[i], '°')}</strong><span class="condition${warning ? ' warning' : ''}">${label}</span>
      <small>Prec. ${unsigned(hour.precipitation_probability?.[i], '%')}</small></button>`);
  });
  const hours = $('#hours');
  const key = [state.resort, state.level, hourDate].join(':');
  const jump = $('#hour-jump');
  const previousScroll = hours.dataset.key === key ? hours.scrollLeft : 0;
  const focusedHour = hours.contains(document.activeElement) ? document.activeElement.dataset.hourIndex : null;
  if (hours.dataset.key !== key) selectedHour = null;
  hours.innerHTML = cards.join('') || `<p class="placeholder">${state.loading ? 'Caricamento delle ore…' : 'Nessuna previsione oraria disponibile.'}</p>`;
  hours.scrollLeft = previousScroll;
  jump.innerHTML = jumpOptions.join('') || '<option>Non disponibile</option>';
  jump.disabled = jumpOptions.length < 2;
  hours.dataset.key = key;
  if (!hours.querySelector('[data-hour-index="' + selectedHour + '"]')) selectedHour = hours.querySelector('.hour')?.dataset.hourIndex;
  inspectHour(Number(selectedHour));
  if (focusedHour != null) hours.querySelector('[data-hour-index="' + focusedHour + '"]')?.focus({preventScroll:true});
  syncHourArrows();
}

function readingDetails(reading) {
  return [
    ['Precipitazioni', unsigned(reading.rain, ' mm')],
    ['Probabilità di precipitazioni', unsigned(reading.prob, '%')],
    ['Neve fresca', unsigned(reading.snow, ' cm')],
    ['Neve al suolo', unsigned(reading.depth, ' cm')],
    ['Vento massimo', [unsigned(reading.wind, ' km/h'), windDirection(reading.dir)].filter(Boolean).join(' ')],
    ['Raffiche', unsigned(reading.gust, ' km/h')]
  ];
}

function renderComparison() {
  const readings = activeReadings(state.day);
  const fields = [
    ['', 'Condizioni', reading => weather(reading.code)[0]],
    ['temp', 'Media min/max', reading => metricText(reading, 'temp')],
    ['', 'Min / max', reading => `${unsigned(reading.min, '°')} / ${unsigned(reading.max, '°')}`],
    ...['rain', 'prob', 'snow', 'depth', 'wind', 'gust'].map((key, index) => [
      key, readingDetails({})[index][0], reading => readingDetails(reading)[index][1]
    ])
  ];
  const highlights = $('#compare-cards');
  const focusedStation = highlights.contains(document.activeElement) ? document.activeElement.dataset.openResort : null;
  highlights.innerHTML = RESORTS.map((resort, i) => {
    const reading = readings[i];
    const [condition, glyph] = weather(reading.code);
    return `<article class="compare-card" style="--station-color:${resort.color}">
      <div><h2><a href="#home" data-open-resort="${i}" aria-label="Meteo di ${resort.name}">${resort.name}</a></h2><p>${altitude(resort)} · ${condition}</p></div>${icon(glyph, 32)}
      <div class="compare-value"><strong>${metricText(reading)}</strong><small>${state.metric === 'temp' ? 'Media min/max' : metrics[state.metric][0]}</small></div></article>`;
  }).join('');
  if (focusedStation != null) highlights.querySelector('[data-open-resort="' + focusedStation + '"]')?.focus({preventScroll:true});
  $('#comparison').innerHTML = `<table class="comparison-matrix" aria-label="Confronto delle tre stazioni"><thead><tr><th scope="col">Dato</th>${RESORTS.map(resort => `<th scope="col" style="--station-color:${resort.color}"><strong>${resort.name}</strong><small>${altitude(resort)}</small></th>`).join('')}</tr></thead>
    <tbody>${fields.map(([id, label, read]) => `<tr${id === state.metric ? ' class="highlighted"' : ''}><th scope="row">${label}</th>${readings.map(value => `<td>${read(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  $('#forecast-table').innerHTML = `<table><thead><tr>${['Giorno','Stazione','Min / max','Condizioni',...readingDetails({}).map(([label]) => label)].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${dates().map(date =>
    activeReadings(date).map((reading, i) => `<tr><td>${dateLabel(date, dateOptions)}</td><th scope="row">${RESORTS[i].name}</th><td>${unsigned(reading.min, '°')} / ${unsigned(reading.max, '°')}</td><td>${weather(reading.code)[0]}</td>${readingDetails(reading).map(([, value]) => `<td>${value}</td>`).join('')}</tr>`).join('')
  ).join('')}</tbody></table>`;
}

function renderModels() {
  const group = state.models[state.level] || {};
  const models = [BEST_MATCH, ...MODEL_SOURCES];
  const modelsStatus = $('#model-status');
  const pending = state.pending.has(state.level);
  const modelMeasure = metrics[state.metric][2];
  const available = MODEL_SOURCES.filter(model => group[model.id]?.some(point => Number.isFinite(modelMeasure(dailyReading(point, state.day))))).length;
  modelsStatus.textContent = pending ? 'Caricamento dei modelli…'
    : state.metric === 'prob' ? 'Probabilità di precipitazioni disponibile solo in Best Match.'
    : `${available} di ${MODEL_SOURCES.length} modelli indipendenti con valori per la misura selezionata.`;
  const modelCards = $('#model-cards');
  const focus = document.activeElement;
  const focusedModel = modelCards.contains(focus) && focus.closest('[data-model]')?.dataset.model;
  const control = focus.matches('a') ? 'a' : 'summary';
  const opened = new Set([...modelCards.querySelectorAll('details[open]')].map(card => card.dataset.model));
  if (!modelCards.children.length) opened.add('best');
  modelCards.innerHTML = models.map(model => {
    const points = model.id === 'best' ? activePoints() : group[model.id];
    const rows = RESORTS.map((resort, i) => [resort.name, metricText(dailyReading(points?.[i], state.day))]);
    const coverage = points?.some(point => point.daily?.time?.includes(state.day));
    return `<details class="panel model-card" data-model="${model.id}"${opened.has(model.id) ? ' open' : ''}><summary>${model.name}</summary><div class="model-body">
      <p class="muted">${model.org}</p>${readingRows(rows)}
      ${coverage || pending ? '' : '<p class="note">Dati non disponibili per questo giorno.</p>'}
      <a href="${model.href}" target="_blank" rel="noopener noreferrer" aria-label="Fonte: ${model.name}">Fonte del modello</a></div></details>`;
  }).join('');

  if (focusedModel) modelCards.querySelector(`[data-model="${focusedModel}"] ${control}`)?.focus({ preventScroll: true });

  const perResort = RESORTS.map((_, i) => MODEL_SOURCES.map(model =>
    metrics[state.metric][2](dailyReading(group[model.id]?.[i], state.day))
  ).filter(Number.isFinite).sort((a, b) => a - b));
  const allValues = perResort.flat();
  const low = allValues.length ? Math.min(...allValues) : 0;
  const high = allValues.length ? Math.max(...allValues) : 0;
  const relative = value => high > low ? (value - low) * 100 / (high - low) : 50;
  const unit = metrics[state.metric][1];
  $('#model-agreement').innerHTML = state.metric === 'prob' ? '<h2 class="model-section-title">Singoli modelli</h2>' : `<div class="panel agreement"><h2>Accordo tra i modelli</h2><p class="muted">Mediana e intervallo delle uscite indipendenti disponibili.</p><div class="agreement-grid">${RESORTS.map((resort, i) => {
    const values = perResort[i];
    if (values.length < 2) return `<article><h3>${resort.name}</h3><p class="note">${pending ? 'Caricamento…' : 'Dati insufficienti'}</p></article>`;
    const median = (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
    const start = relative(values[0]), end = relative(values.at(-1));
    return `<article><h3>${resort.name}</h3><strong>${unsigned(median, unit)}</strong>
      <div class="range" aria-hidden="true" style="--station-color:${resort.color};--from:${start}%;--length:${end - start}%;--median:${relative(median)}%"><i></i><b></b></div>
      <p class="note">${unsigned(values[0], unit)} / ${unsigned(values.at(-1), unit)} · ${values.length} modelli</p></article>`;
  }).join('')}</div></div><h2 class="model-section-title">Singoli modelli</h2>`;
}

async function loadModels(force = false) {
  const level = state.level;
  if (state.pending.has(level) || (!force && state.models[level])) return;
  state.pending.add(level);
  if (state.page === 'modelli') renderModels();
  const results = await Promise.allSettled(MODEL_SOURCES.map(model => fetchWeather(RESORTS.map(resort => resort[level]), model.model)));
  state.models[level] = Object.fromEntries(MODEL_SOURCES.map((model, i) => [model.id, results[i].status === 'fulfilled' ? results[i].value : state.models[level]?.[model.id]]));
  state.pending.delete(level);
  if (state.page === 'modelli' && state.level === level) renderModels();
}

async function refreshForecast() {
  if (state.loading) return;
  state.loading = true;
  $('#refresh').disabled = true;
  render();
  state.errors = new Set();
  await Promise.all(['top', 'valley'].map(async level => {
    try {
      state.forecast[level] = await fetchWeather(RESORTS.map(resort => resort[level]));
      state.updated[level] = Date.now();
    } catch {
      state.errors.add(level);
    }
    if (state.level === level) render();
  }));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ forecast: state.forecast, updated: state.updated })); } catch {}
  state.loading = false;
  $('#refresh').disabled = false;
  render();
  if (state.page === 'modelli') loadModels(true);
}

const chartDefinitions = [
  { title: 'Temperatura', unit: ' °C', caption: 'Media tra minima e massima. Le linee verticali mostrano l’intervallo.', read: metrics.temp[2] },
  { title: 'Precipitazioni', unit: ' mm', caption: 'Accumulo giornaliero complessivo.', read: metrics.rain[2], bars: true },
  { title: 'Probabilità di precipitazioni', unit: '%', caption: 'Valore massimo previsto nella giornata.', read: metrics.prob[2], max: 100 },
  { title: 'Vento e raffiche', unit: ' km/h', caption: 'Massimi giornalieri. Il tratteggio indica le raffiche.', read: metrics.wind[2], secondary: metrics.gust[2] },
  { title: 'Neve fresca', unit: ' cm', caption: 'Nuovo accumulo previsto nella giornata.', read: metrics.snow[2], bars: true },
  { title: 'Neve al suolo', unit: ' cm', caption: 'Spessore stimato alle 12:00 locali.', read: metrics.depth[2] }
];

function mountCharts() {
  const chartNames = ['Temperatura', 'Precipitazioni', 'Probabilità', 'Vento', 'Neve fresca', 'Neve al suolo'];
  $('#chart-jump').innerHTML = chartNames.map((name, i) => `<button type="button" data-chart-index="${i}">${name}</button>`).join('');
  $('#chart-jump').onclick = event => {
    const button = event.target.closest('[data-chart-index]');
    const card = button && $('#plot-' + button.dataset.chartIndex)?.closest('article');
    if (!card) return;
    card.scrollIntoView({ behavior: scrolling(), block: 'start' });
    card.querySelector('svg').focus({ preventScroll: true });
    animate(card, 'chart-picked');
  };
  $('#chart-legend').innerHTML = RESORTS.map(resort => `<span><svg width="29" height="13" viewBox="0 0 29 13" aria-hidden="true"><path d="M0 6.5h29" stroke="${resort.color}" stroke-width="2" stroke-dasharray="${resort.dash}"/>${chartMarker(14.5, 6.5, 3.2, resort)}</svg>${resort.name}</span>`).join('');
  $('#charts').innerHTML = chartDefinitions.map((chart, i) => `<article class="panel chart-card"><h3 id="chart-name-${i}">${chart.title}</h3><p class="muted">${chart.caption}</p>
    <svg id="plot-${i}" viewBox="0 0 540 225" tabindex="0" role="group" aria-labelledby="chart-name-${i}" aria-describedby="chart-values-${i}" aria-keyshortcuts="ArrowLeft ArrowRight Home End"></svg><p class="chart-values" id="chart-values-${i}" aria-live="polite"></p></article>`).join('');
}

function chartMarker(x, y, radius, resort) {
  if (resort.mark === 'square') return `<rect x="${x - radius}" y="${y - radius}" width="${radius * 2}" height="${radius * 2}" fill="${resort.color}"/>`;
  if (resort.mark === 'diamond') return `<path d="M${x} ${y - radius}l${radius} ${radius}l-${radius} ${radius}l-${radius} -${radius}Z" fill="${resort.color}"/>`;
  return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${resort.color}"/>`;
}

function plotChart(chart, index) {
  const svg = $('#plot-' + index);
  const days = dates();
  const dayIndex = days.indexOf(state.day);
  const series = RESORTS.map((_, i) => days.map(date => dailyReading(activePoints()[i], date)));
  const temp = chart.read === metrics.temp[2];
  const values = series.flatMap(points => points.flatMap(point => [chart.read(point), chart.secondary?.(point), ...(temp ? [point.min, point.max] : [])])).filter(Number.isFinite);
  const width = Math.max(260, Math.round(svg.getBoundingClientRect().width) || 540);
  const top = 13, bottom = 194, left = 51, right = width - 18;
  const min = temp && values.length ? Math.floor(Math.min(...values) / 5) * 5 : 0;
  const step = chart.unit === ' km/h' ? 10 : 5;
  const max = chart.max || Math.max(min + step, Math.ceil(Math.max(min, ...values) / step) * step);
  const x = i => left + (right - left) * i / (days.length - 1);
  const y = value => bottom - (bottom - top) * (value - min) / (max - min);
  const plot = [];
  plot.push(`<rect x="${x(dayIndex) - 8}" y="${top}" width="16" height="${bottom - top}" fill="#e2edf0"/>`);
  for (let i = 0; i <= 4; i++) {
    const value = min + (max - min) * i / 4;
    plot.push(`<line x1="${left - 8}" x2="${right + 8}" y1="${y(value)}" y2="${y(value)}" stroke="#d3dfe4"/><text x="0" y="${y(value) + 4}">${unsigned(value, chart.unit)}</text>`);
  }
  days.forEach((date, i) => {
    if (width < 420 && i % 2 !== 0) return;
    plot.push(`<text x="${x(i)}" y="215" text-anchor="middle" font-weight="${i === dayIndex ? 800 : 450}">${date.slice(-2)}</text>`);
  });
  const pointLine = (read, points, resort, dash) => {
    const color = resort.color;
    let continuous = false;
    const commands = [];
    points.forEach((reading, i) => {
      const value = read(reading);
      if (!Number.isFinite(value)) { continuous = false; return; }
      commands.push(`${continuous ? 'L' : 'M'} ${x(i)} ${y(value)}`);
      continuous = true;
      plot.push(chartMarker(x(i), y(value), i === dayIndex ? 4 : 2.5, resort));
    });
    plot.push(`<path d="${commands.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="${dash}"/>`);
  };
  series.forEach((points, station) => {
    const resort = RESORTS[station];
    const color = resort.color;
    if (chart.bars) {
      const barWidth = width < 360 ? 4 : 6;
      points.forEach((reading, i) => {
        const value = chart.read(reading);
        if (!Number.isFinite(value)) return;
        const height = Math.max(1, bottom - y(value));
        const barX = x(i) + (station - 1.5) * barWidth;
        plot.push(`<rect x="${barX}" y="${bottom - height}" width="${barWidth - 1}" height="${height}" fill="${color}"/>`);
        if (i === dayIndex) plot.push(chartMarker(barX + (barWidth - 1) / 2, Math.max(top, bottom - height - 4), 2.6, resort));
      });
      return;
    }
    if (temp) points.forEach((reading, i) => {
      if (!Number.isFinite(reading.min) || !Number.isFinite(reading.max)) return;
      plot.push(`<line x1="${x(i)}" x2="${x(i)}" y1="${y(reading.min)}" y2="${y(reading.max)}" stroke="${color}" opacity=".28" stroke-width="2"/>`);
    });
    pointLine(chart.read, points, resort, chart.secondary ? '' : resort.dash);
    if (chart.secondary) pointLine(chart.secondary, points, resort, '3 5');
  });
  if (!values.length) plot.push(`<text x="${width / 2}" y="104" text-anchor="middle">Dati non disponibili</text>`);
  svg.setAttribute('viewBox', `0 0 ${width} 225`);
  svg.innerHTML = plot.join('');

  function details(i) {
    return RESORTS.map((resort, station) => {
      const reading = series[station][i];
      const amount = unsigned(chart.read(reading), chart.unit);
      const full = temp ? `${amount} (${unsigned(reading.min, '°')} / ${unsigned(reading.max, '°')})`
        : chart.secondary ? `${amount} · raffiche ${unsigned(chart.secondary(reading), chart.unit)}` : amount;
      return `${resort.name} ${full}`;
    });
  }

  $('#chart-values-' + index).textContent = `${dateLabel(state.day, dateOptions)} · ${details(dayIndex).join(' | ')}`;
  const pointerDay = event => {
    const box = svg.getBoundingClientRect();
    const plotX = (event.clientX - box.left) * width / box.width;
    return Math.max(0, Math.min(days.length - 1, Math.round((plotX - left) / (right - left) * (days.length - 1))));
  };
  svg.onpointermove = event => {
    if (event.pointerType === 'touch') return;
    const i = pointerDay(event);
    const tip = $('#chart-tooltip');
    tip.textContent = [dateLabel(days[i], dateOptions), ...details(i)].join('\n');
    tip.hidden = false;
    const rect = tip.getBoundingClientRect();
    const tipX = Math.max(8, Math.min(event.clientX + 13, window.innerWidth - rect.width - 8));
    const tipY = Math.max(8, event.clientY + 13 + rect.height < window.innerHeight ? event.clientY + 13 : event.clientY - rect.height - 12);
    tip.style.transform = `translate(${tipX}px, ${tipY}px)`;
  };
  svg.onpointerleave = hideTooltip;
  svg.onclick = event => selectDay(days[pointerDay(event)]);
  svg.onkeydown = event => {
    const moves = { ArrowLeft: Math.max(0, dayIndex - 1), ArrowRight: Math.min(days.length - 1, dayIndex + 1), Home: 0, End: days.length - 1 };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    selectDay(days[moves[event.key]]);
  };
}

function hideTooltip() { $('#chart-tooltip').hidden = true; }

function selectDay(date) {
  state.day = date;
  hideTooltip();
  render();
}

function render() {
  syncControls();
  if (state.page === 'home') renderHome();
  if (state.page === 'confronto') renderComparison();
  if (state.page === 'grafici') chartDefinitions.forEach(plotChart);
  if (state.page === 'modelli') renderModels();
}

function navigate(moveFocus = false) {
  const fragment = location.hash.slice(1);
  const requested = fragment === 'andamento' ? 'grafici' : fragment;
  const page = pages.includes(requested) ? requested : 'home';
  if (state.page === page) return;
  state.page = page;

  hideTooltip();
  document.querySelectorAll('[data-page]').forEach(section => { section.hidden = section.id !== page; });
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  render();
  animate(document.getElementById(page));
  if (moveFocus) {
    window.scrollTo(0, 0);
    document.querySelector('#' + page + ' h1').focus({ preventScroll: true });
  }
  if (page === 'modelli') loadModels();
}

mountControls();
mountCharts();
navigate();
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('resize', () => {
  if (state.page === 'grafici') chartDefinitions.forEach(plotChart);
  if (state.page === 'home') syncHourArrows();
});
function loadMap(force = false) {
  if (mapModule) return force ? mapModule.then(api => api?.refresh()) : mapModule;
  mapModule = import('./map/map.js').then(({ mount }) =>
    mount(RESORTS, state.resort, chooseStation, force)
  ).catch(() => {
    $('#map-feedback').textContent = 'Mappa non disponibile. Riprova con Aggiorna.';
    mapModule = undefined;
  });
  return mapModule;
}
new IntersectionObserver(([entry], observer) => {
  if (entry.isIntersecting) { loadMap(); observer.disconnect(); }
}, {rootMargin:'160px'}).observe($('#ski-map'));
$('#open-map').onclick = () => {
  loadMap();
  $('#map-title').focus({preventScroll:true});
  $('#ski-map').scrollIntoView({behavior:scrolling()});
};
$('#refresh').onclick = () => {
  animate($('#refresh'), 'feedback');
  refreshForecast();
  loadMap(true);
};
refreshForecast();
setInterval(refreshForecast, 30 * 60 * 1000);
