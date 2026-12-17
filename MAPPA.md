# Mappa delle piste
La Home carica public/map/map.js solo in prossimità della mappa o su comando. Leaflet 1.9.4 è incluso con licenza BSD. Nessun caricamento di modelli o animazione continua.

In public/forecast.js il gestore di #refresh avvia refreshForecast() e loadMap(true). Il secondo forza una richiesta Overpass per le tre aree e tre chiamate a /api/openings/{id}, anche a cache valida. Il codice in public/map/geo.js conserva i nodi OSM senza semplificazione, usa il centro del perimetro per i rifugi mappati come edifici e mantiene grigi i tratti senza difficoltà. I dati della sessione scadono dopo un'ora. Gli estratti JSON del 17 dicembre 2026 provengono dall'API OSM /api/0.6/map.json, © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright.

Il Worker in worker/index.js legge i bollettini di Colere e Monte Pora. Per Foppolo o per una singola apertura confermata, inserire in overrides sotto la stazione la chiave OSM con valore {open: true, until: 'data e ora ISO con fuso orario'} e ripubblicare. Senza conferma o oltre 15 minuti dalla consultazione compare In aggiornamento. Il dato orario è quello di consultazione, non di emissione del bollettino.

Per creare il pacchetto eseguire node scripts/build.mjs e node scripts/validate-artifact.mjs con Node 22. Il Worker serve gli asset incorporati solo quando richiesti.
