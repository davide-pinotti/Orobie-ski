# Orobie Ski

Sito meteo per Colere, Foppolo e Monte Pora. Comprende previsioni, confronto, grafici, modelli meteorologici, webcam e mappa Leaflet delle piste.

## Sorgenti

- `public/`: interfaccia HTML, CSS, JS, immagini, font e dati geografici.
- `worker/index.js`: servizio HTTP per gli asset e per la lettura dei bollettini ufficiali.
- `scripts/`: generazione del Worker e test.
- `MAPPA.md`: documentazione delle fonti e degli aggiornamenti.

## Build e test

Richiede Node.js 22 o successivo. Non richiede chiavi API né dipendenze npm per la build.

```sh
npm test
npm run build
```

Il file risultante è `dist/server/index.js`, un Worker ESM. Per mantenerne tutte le funzionalità è necessario un hosting compatibile con Workers, incluse le richieste a `/api/openings/`. Un hosting esclusivamente statico può mostrare l'interfaccia, ma non eseguire il servizio dei bollettini.

## Fonti e licenze

Open-Meteo per le previsioni. OpenStreetMap contributors (ODbL 1.0) per le geometrie. Leaflet, font e fotografie mantengono le rispettive licenze e attribuzioni, riportate nei file e nella pagina Modelli. I dati sulle aperture dipendono dalla disponibilità dei bollettini del gestore e non vengono dedotti dalle previsioni.
