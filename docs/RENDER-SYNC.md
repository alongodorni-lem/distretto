# Sincronizzazione Drupal → Astro → Render

Documento operativo. Distingue ciò che è stato verificato nel repository e sulle API da ciò che resta da configurare su Render.

## 1. Come funziona oggi la sincronizzazione

Verificato nel repository e sulle API pubbliche:

- Drupal resta la fonte editoriale. Il clone legge solo GET JSON:API da `https://www.distrettolaghi.it`.
- Astro è configurato con `output: "static"` in `astro.config.mjs`. Le pagine non interrogano Drupal a ogni visita.
- I contenuti importati stanno in `data/archive/`, cartella esclusa da git (`.gitignore`).
- L'import completo è `scripts/drupal/import.mjs`, richiamato da `npm run drupal:import`.
- `npm run build` esegue `scripts/ensure-archive.mjs`, poi `astro build`, poi `scripts/build-details.mjs`.
- `ensure-archive.mjs` importa da Drupal solo se l'archivio locale è assente o sotto le soglie minime. Se l'archivio è già completo, la build riusa i JSON presenti.
- Prima di questo intervento `npm run drupal:sync` richiamava l'import completo con `--sync`: riscaricava i tipi e univa per UUID, senza un controllo incrementale su `changed`.
- Non risultano Cron Job, Deploy Hook o sincronizzazioni automatiche in `render.yaml`.
- `render.yaml` descrive un servizio `type: web` con `runtime: static`, `buildCommand: npm ci && npm run build`, `staticPublishPath: dist`. È un Render Static Site, non un Web Service Node.
- Il sito live `https://distretto.onrender.com` risponde con HTML statico, header `x-robots-tag: noindex, nofollow` e `server: cloudflare`.
- Campi JSON:API verificati il 29 dicembre 2026 su `node/evento`:
  - UUID = `id`
  - `created` = stringa ISO
  - `changed` = oggetto `{ value, preserve }`
  - `status` = booleano
  - filtro data: il path deve essere `changed.value` (`changed` viene rifiutato)
  - i filtri `changed.value` e `created` accettano timestamp Unix; un valore ISO-8601 viene ignorato e l'API restituisce l'elenco non filtrato
  - `sort=-changed.value` valido
  - `filter[created]` con timestamp Unix valido
  - `filter[status]=0` restituisce elenco vuoto sull'API pubblica
  - UUID inesistente: HTTP 404
  - traduzioni `en`/`fr`/`de` presenti, stesso UUID, alias diversi
  - collection `file/file` pubblica, con `changed.value` filtrabile tramite timestamp Unix
- L'archivio locale italiano non salvava `created`. L'import attuale ora lo conserva.
- Le preferenze visitatore stanno in `localStorage` del browser. L'anagrafica soci sta in `data/source/soci.json`, versionata e distinta dall'archivio Drupal.

Non verificato in questa sessione: il log interno di un Manual Deploy Render e l'eventuale cache di build del servizio live.

## 2. Cosa succede oggi premendo Manual Deploy

Dal codice versionato:

1. Render esegue `npm ci && npm run build`.
2. La build chiama `ensure-archive.mjs`.
3. `data/archive/` non è nel repository. Su un clone pulito l'archivio risulta assente, quindi `ensure-archive.mjs` lancia l'import completo da Drupal.
4. Astro genera le pagine statiche dai JSON appena importati.
5. `build-details.mjs` genera le schede di dettaglio.

Quindi, se il Manual Deploy parte da un workspace senza archivio, i contenuti pubblicati sono quelli Drupal al momento della build. Se un ambiente di build conservasse un archivio precedente completo, `ensure-archive.mjs` non reimporterebbe. Questo secondo caso non è stato osservato sul servizio live.

Un Manual Deploy non aggiorna Drupal e non modifica DNS o Cloudflare.

## 3. Modifiche implementate

- Sincronizzazione incrementale per UUID, `created`, `changed.value` e `status`.
- Comandi `drupal:check`, `drupal:sync`, `drupal:events`, `drupal:reconcile`, `drupal:status`, `drupal:cron`.
- Lock su file per impedire sincronizzazioni sovrapposte.
- In caso di errore Drupal resta l'ultimo archivio valido. Un elenco vuoto o un calo anomalo non cancella i contenuti.
- Riconciliazione completa per contenuti non più pubblicati o cancellati, solo dopo un elenco Drupal riuscito.
- Aggiornamento di alias, date evento, media correlati e traduzioni `en`/`fr`/`de` in `data/archive/i18n/`.
- Le pagine italiane restano generate dall'archivio `it`, come nell'architettura attuale.
- Deploy Hook opzionale tramite `RENDER_DEPLOY_HOOK_URL`, solo lato server e solo se esistono modifiche.
- Predisposizione PostgreSQL opzionale (`DATABASE_URL` + pacchetto `pg`), non attivata.
- Dashboard locale protetta da `ADMIN_TOKEN`, in ascolto su `127.0.0.1`.
- Conservazione di soci, segnalazioni, booking, overrides, classificazioni validate e preferenze browser.
- Resta l'esclusione degli eventi terminati da oltre 30 giorni.

Il Cron Job Render ha filesystem temporaneo. Non può essere l'archivio del Static Site. Per questo il Cron controlla Drupal e, se ci sono modifiche, chiama il Deploy Hook. La build statica rigenera l'archivio con `ensure-archive.mjs`.

## 4. Servizi Render necessari

Già previsto:

- Static Site `distretto` (`runtime: static`).

Da configurare a mano, senza attivarli da questo repository:

- Deploy Hook del Static Site.
- Uno o più Cron Job Node, se si vuole l'aggiornamento periodico.
- PostgreSQL solo se si vuole stato/archivio persistente tra Cron e build. Non è obbligatorio per il flusso Static Site + Deploy Hook.

Non serve trasformare il sito in Web Service, salvo una futura scelta SSR.

## 5. Build Command

Static Site:

```text
npm ci && npm run build
```

Cron Job:

```text
npm ci
```

Se in futuro si usa PostgreSQL, installare anche `pg` nel Cron e nella build.

## 6. Start Command

Il Static Site non usa Start Command: pubblica `dist`.

Cron Job, esempi:

```text
npm run drupal:cron -- --job=homepage --deploy
npm run drupal:cron -- --job=news --deploy
npm run drupal:cron -- --job=content --deploy
npm run drupal:cron -- --job=reconcile --deploy
```

In locale la dashboard si avvia con `npm run admin` dopo aver impostato `ADMIN_PASSWORD`.

## 7. Come configurare un Render Cron Job

1. Creare un Cron Job Node collegato allo stesso repository.
2. Build Command: `npm ci`.
3. Start Command: uno dei comandi del punto 6.
4. Schedule desiderati:
   - eventi e homepage: ogni 15 minuti (`*/15 * * * *`)
   - news: ogni 30 minuti (`*/30 * * * *`)
   - altri contenuti: ogni 6 ore (`0 */6 * * *`)
   - riconciliazione notturna: `0 1 * * *` UTC, cioè le 02:00 in ora solare italiana
5. Impostare le variabili del punto 8.
6. Non usare il disco del Cron come archivio del sito.

Un esempio non attivo è in `render.cron.example.yaml`. Non è incluso in `render.yaml`, per non creare servizi a pagamento in automatico.

Senza `DATABASE_URL` ogni Cron riparte da filesystem vuoto. In quel caso il controllo usa Drupal e, se trova modifiche rispetto alla finestra o se `--deploy` è attivo dopo una sync con cambiamenti, chiama il Deploy Hook. Lo stato persistente tra un Cron e l'altro richiede PostgreSQL oppure un altro archivio esterno.

## 8. Variabili di ambiente

Static Site:

- `DRUPAL_BASE_URL=https://www.distrettolaghi.it`
- `PUBLIC_SITE_ENV=staging`
- `STAGING_URL=https://distretto.onrender.com`
- `PUBLIC_ALLOW_INDEX=false`
- `DATABASE_URL` solo se PostgreSQL è stato creato

Cron Job:

- `DRUPAL_BASE_URL=https://www.distrettolaghi.it`
- `RENDER_SYNC_DEPLOY=true`
- `RENDER_DEPLOY_HOOK_URL` = URL segreto del Deploy Hook
- `DATABASE_URL` opzionale

Dashboard locale:

- `ADMIN_PASSWORD` obbligatoria
- `ADMIN_PORT=4330`
- `ADMIN_HOST=127.0.0.1`
- URL riservato: `http://127.0.0.1:4330/riservato`

Non inserire il Deploy Hook nel frontend, in `public/` o in file versionati.

## 9. Come effettuare un aggiornamento manuale

In locale:

```text
npm run drupal:status
npm run drupal:check
npm run drupal:sync
npm run drupal:events
npm run drupal:reconcile
npm run build
```

Oppure dalla dashboard: `npm run admin`, poi i pulsanti protetti.

Su Render, dopo la configurazione: Manual Deploy del Static Site, oppure attesa del Cron che chiama il Deploy Hook. La redazione continua a lavorare solo su Drupal.

## 10. Come verificare una sincronizzazione riuscita

- `npm run drupal:status` mostra Drupal raggiungibile, ultima sync e conteggi.
- `data/logs/last-sync.json` e `data/logs/sync-log.json` registrano esito, durata, aggiunti, aggiornati, rimossi.
- `data/archive/sync-state.json` contiene l'ultima sincronizzazione completata con successo.
- `data/archive/manifest.json` aggiorna `importedAt` solo dopo una sync riuscita.
- Se Drupal non risponde, i JSON in `data/archive/` restano quelli precedenti e `keptPrevious` è vero.
- Sul sito statico, dopo build e deploy, homepage ed eventi devono riflettere l'archivio rigenerato.

## 11. Costi aggiuntivi da verificare

Da controllare sul listino Render aggiornato, senza attivarli da qui:

- Cron Job: di solito non sono gratuiti come un semplice Static Site.
- PostgreSQL: servizio a pagamento, opzionale.
- Minuti di build aggiuntivi se il Deploy Hook rigenera spesso il Static Site.
- Eventuale disco persistente: non necessario per l'architettura statica scelta.

Questo intervento non ha creato servizi Render, non ha fatto push e non ha eseguito deploy.
