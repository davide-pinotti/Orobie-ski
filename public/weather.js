const MODEL_SOURCES = [
{id:'icon',name:'DWD · ICON Seamless',model:'icon_seamless',org:'Servizio meteorologico tedesco · ICON Europa',href:'https://www.dwd.de/EN/weather/weather_climate_local/weather_local_node.html'},
{id:'ecmwf',name:'ECMWF · IFS 0.25°',model:'ecmwf_ifs025',org:'Centro europeo per le previsioni a medio termine',href:'https://www.ecmwf.int/en/forecasts'},
{id:'gfs',name:'NOAA · GFS Seamless',model:'ncep_gfs_seamless',org:'National Centers for Environmental Prediction · USA',href:'https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast'},
{id:'meteoFrance',name:'Météo-France · ARPEGE',model:'meteofrance_seamless',org:'Modello globale/europeo · AROME solo dove coperto',href:'https://meteofrance.com/'},
{id:'ukmo',name:'UK Met Office · Global',model:'ukmo_seamless',org:'Servizio meteorologico nazionale britannico',href:'https://www.metoffice.gov.uk/'},
{id:'gem',name:'Environment Canada · GEM',model:'cmc_gem_seamless',org:'Canadian Meteorological Centre · modello globale',href:'https://weather.gc.ca/'},
{id:'italia',name:'ItaliaMeteo / ARPAE · ICON-2I',model:'italia_meteo_arpae_icon_2i',org:'Modello italiano ad area limitata · fino a 72 ore',href:'https://www.agenziaitaliameteo.it/meteo/previsioni/previsioni-a-breve-termine-italia/'}
];

const RESORTS = [
  { id: 'colere', name: 'Colere', area: 'Val di Scalve', color: '#12647b', dash: '', mark: 'circle',
    pistes: 'https://www.colere.it/impianti', webcam: 'https://www.colere.it/webcam',
    valley: [45.97426, 10.08507, 1120], top: [45.97426, 10.08507, 2112] },
  { id: 'pora', name: 'Monte Pora', area: 'Alta Val Seriana', color: '#a13f25', dash: '7 4', mark: 'square',
    pistes: 'https://www.montepora.com/impianti/', webcam: 'https://www.montepora.com/webcam/',
    valley: [45.88438, 10.11083, 1389], top: [45.88438, 10.11083, 1861] },
  { id: 'foppolo', name: 'Foppolo', area: 'Alta Val Brembana', color: '#58488e', dash: '2 4', mark: 'diamond',
    pistes: 'https://belmont-alpidibergamo.it/skiarea', webcam: 'https://foppolowebcam.com/',
    valley: [46.0484, 9.7557, 1635], top: [46.0501038, 9.7691649, 2100] }
];
const BEST_MATCH = { id: 'best', name: 'Open-Meteo · Best Match', org: 'Selezione automatica dei modelli disponibili', href: 'https://open-meteo.com/en/docs' };
const ZONE = 'Europe/Rome';
const CACHE_KEY = 'meteoInQuota-v3';
const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const unsigned = (value, unit = '') => Number.isFinite(value) ? number.format(value) + unit : '—';
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONE });
const localClock = new Intl.DateTimeFormat('it-IT', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
const today = () => localDate.format(new Date());
const timeLabel = date => localClock.format(date);
const dateLabel = (date, options) => new Intl.DateTimeFormat('it-IT', { ...options, timeZone: ZONE }).format(new Date(date + 'T12:00:00Z'));
const dateAt = offset => localDate.format(new Date(Date.parse(today() + 'T12:00:00Z') + offset * 86400000));
const centimeters = value => Number.isFinite(value) ? value * 100 : null;
const windDirection = value => Number.isFinite(value) ? ['N','NE','E','SE','S','SO','O','NO'][Math.round((value % 360) / 45) % 8] : '';

function weather(code) {
  if (code === 0) return ['Sereno', 'sun'];
  if (code === 1 || code === 2) return ['Parzialmente nuvoloso', 'partly'];
  if (code === 3) return ['Coperto', 'cloud'];
  if (code === 45 || code === 48) return ['Nebbia', 'fog'];
  if ([56, 57, 66, 67].includes(code)) return ['Pioggia gelata', 'rain'];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ['Neve', 'snow'];
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return ['Pioggia', 'rain'];
  if ([95, 96, 99].includes(code)) return ['Temporale', 'storm'];
  return ['Condizioni non disponibili', 'unknown'];
}

const cloud = '<path d="M6 17a4 4 0 0 1-.2-8A5.2 5.2 0 0 1 16 8.5a4.25 4.25 0 1 1 1.8 8.5Z"/>';
const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>';
const weatherShapes = {
  sun, moon: '<path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z"/>',
  partly: '<path d="M3 8h1m1-4 1 1m4-3v2m5 1 1-1M6.5 9a4 4 0 0 1 6-3"/>' + cloud,
  cloud, rain: cloud + '<path d="m8 19-1 2m6-2-1 2m6-2-1 2"/>',
  snow: cloud + '<path d="M8 20v1m4-1v1m4-1v1"/>', fog: cloud + '<path d="M6 20h12"/>',
  storm: cloud + '<path d="m13 16-3 4h3l-2 3"/>', unknown: '<path d="M7 12h10"/>'
};

function icon(shape, size = 25) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${weatherShapes[shape] || weatherShapes.unknown}</svg>`;
}

const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant';
const HOURLY = 'temperature_2m,weather_code,is_day,precipitation_probability,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,snow_depth';

async function fetchWeather(points, model = null) {
  const params = new URLSearchParams({
    latitude: points.map(point => point[0]).join(','),
    longitude: points.map(point => point[1]).join(','),
    elevation: points.map(point => point[2]).join(','),
    daily: model ? DAILY : DAILY + ',precipitation_probability_max',
    hourly: model ? 'snow_depth' : HOURLY,
    timezone: ZONE,
    forecast_days: model === 'italia_meteo_arpae_icon_2i' ? '3' : '9',
    cell_selection: 'land'
  });
  if (model) params.set('models', model);
  else params.set('current', 'temperature_2m,weather_code,is_day,wind_speed_10m,wind_gusts_10m');
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Open-Meteo HTTP ' + response.status);
  const items = await response.json();
  if (!Array.isArray(items) || items.length !== points.length) throw new Error('Risposta meteo incompleta');
  return items;
}

function dailyReading(point, date) {
  const d = point?.daily;
  const i = d?.time?.indexOf(date) ?? -1;
  if (i < 0) return {};
  const h = point.hourly?.time?.indexOf(date + 'T12:00') ?? -1;
  return {
    min: d.temperature_2m_min?.[i], max: d.temperature_2m_max?.[i],
    rain: d.precipitation_sum?.[i], prob: d.precipitation_probability_max?.[i],
    snow: d.snowfall_sum?.[i], depth: centimeters(point.hourly?.snow_depth?.[h]),
    wind: d.wind_speed_10m_max?.[i], gust: d.wind_gusts_10m_max?.[i],
    dir: d.wind_direction_10m_dominant?.[i], code: d.weather_code?.[i]
  };
}
