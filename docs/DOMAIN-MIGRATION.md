# Migrazione di dominio verso www.lagomaggiore.it

Questo documento prepara il trasferimento. Non autorizza il cambio DNS, il deploy del Worker, né modifiche a Drupal o Cloudflare.

## Domini

| Ruolo | Variabile | Valore predisposto |
| --- | --- | --- |
| Portale pubblico futuro | `PUBLIC_SITE_URL` | `https://www.lagomaggiore.it` |
| Dominio storico | `LEGACY_SITE_URL` | `https://www.distrettolaghi.it` |
| Origine Drupal attuale | `DRUPAL_BASE_URL` | `https://www.distrettolaghi.it` |
| Origine CMS futura | `FUTURE_DRUPAL_ORIGIN` | `https://cms.distrettolaghi.it` |
| Staging Render | `STAGING_URL` | `https://distretto.onrender.com` |

Copiare `.env.example` in `.env` solo in locale. L'importazione Drupal continua a usare `DRUPAL_BASE_URL` finché `cms.distrettolaghi.it` non esiste.

## Stato attuale

Oggi `lagomaggiore.it` reindirizza verso `distrettolaghi.it`. Il verso futuro è l'opposto: il dominio storico farà 301 verso il nuovo, conservando percorso e query string.

`distretto.onrender.com` resta noindex. I canonical di produzione passano a `https://www.lagomaggiore.it` solo con `PUBLIC_SITE_ENV=production`.

## Alias e lingue

Gli alias Drupal restano invariati, prefisso lingua compreso:

- `/it/...`
- `/en/...`
- `/fr/...`
- `/de/...`

Le homepage di lingua sono predisposte su `/it`, `/en`, `/fr`, `/de`. Le schede inglesi, francesi e tedesche restano su Drupal finché non vengono migrate. Nessuna pagina storica viene mandata alla homepage.

## Canonical, hreflang, Open Graph, sitemap

- Staging: canonical su `STAGING_URL`, `noindex, nofollow`, `public/robots.txt` con `Disallow: /`.
- Produzione futura: canonical, Open Graph, JSON-LD e sitemap su `PUBLIC_SITE_URL`.
- hreflang di homepage: `it`, `en`, `fr`, `de`, `x-default` verso `/it`.
- Le schede di contenuto dichiarano solo la lingua reale della pagina, perché gli alias stranieri non coincidono con quelli italiani.
- Sitemap di produzione predisposta in `docs/SITEMAP-PRODUCTION.xml`.

## Mappa URL

`docs/REDIRECT-MAP.csv` nasce da `data/source/url.csv`.

Colonne: `OLD_URL`, `NEW_URL`, `CONTENT_TYPE`, `LANGUAGE`, `DESTINATION_SERVER`, `EXPECTED_STATUS`, `VERIFICATION_STATUS`.

Le righe rotte `http://default/node/...` vengono normalizzate sul percorso `/lingua/node/...`, non sulla homepage.

## Comandi locali

```bash
npm run migration:map
npm run migration:sitemap
npm run test:migration
npm run migration:verify
npm run migration:simulate
```

## Cosa non fare in questa fase

- Non cambiare DNS.
- Non modificare Drupal.
- Non pubblicare il Worker Cloudflare.
- Non puntare `lagomaggiore.it` a Render.
- Non togliere il noindex da `distretto.onrender.com`.
