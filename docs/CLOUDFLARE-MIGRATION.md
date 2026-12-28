# Cloudflare Worker di migrazione

Il Worker è predisposto in `workers/migration-router/` e **non va pubblicato** in questa fase. Nessuna zona DNS e nessuna route Cloudflare vengono toccate.

## File

- `workers/migration-router/router.mjs` — regole condivise con il simulatore locale
- `workers/migration-router/worker.mjs` — ingresso Cloudflare
- `workers/migration-router/wrangler.toml` — variabili, senza route di produzione
- `workers/migration-router/migrated-paths.json` — generato da `npm run migration:map`

## Funzioni previste

1. Redirect 301 da `distrettolaghi.it` e `www.distrettolaghi.it` a `https://www.lagomaggiore.it`.
2. Conservazione integrale del percorso.
3. Conservazione della query string.
4. Normalizzazione HTTPS e `www` in un solo salto.
5. Nessuna catena del tipo vecchio dominio → apex nuovo → www nuovo.
6. Nessun redirect da `www.lagomaggiore.it` verso `distrettolaghi.it`.
7. Pagine migrate verso Render.
8. Pagine non ancora migrate verso Drupal.
9. Immagini, PDF e file in `/sites/`, `/themes/`, `/modules/`, `/core/` verso l'origine CMS.
10. Percorsi `/en/*`, `/fr/*`, `/de/*` verso Drupal, tranne le homepage di lingua già presenti sul portale.
11. Blocco di `/admin`, `/user`, `/jsonapi`, `/oauth`, `/api` sul dominio pubblico.

Finché `CMS_READY` è `false`, l'origine Drupal resta `DRUPAL_BASE_URL`. Quando esisterà `https://cms.distrettolaghi.it`, si imposterà `CMS_READY=true` e `FUTURE_DRUPAL_ORIGIN`.

## Ordine di cutover futuro

1. Pubblicare il portale su Render con canonical di produzione e index solo quando richiesto.
2. Portare Drupal su un'origine indipendente, senza spegnere gli alias pubblici.
3. Pubblicare il Worker sulle zone dei due domini.
4. Verificare un campione di URL con `npm run migration:verify`.
5. Solo dopo, aggiornare Search Console.

## Simulazione locale

```bash
npm run preview
npm run migration:simulate
curl.exe -H "Host: www.lagomaggiore.local" http://127.0.0.1:8787/it/esplora
curl.exe -I -H "Host: www.distrettolaghi.it" http://127.0.0.1:8787/it/ospitalita/il-gridone?utm=test
```

Non modificare il file hosts. Non attivare route Cloudflare.
