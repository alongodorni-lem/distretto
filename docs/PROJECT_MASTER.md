# Distretto dei Laghi — progetto master

Clone locale del portale turistico. Drupal resta la fonte editoriale. Il sito originale non viene modificato.

## Obiettivo

Portale Astro navigabile, con contenuti reali importati in sola lettura, homepage esistente conservata, noindex, nessuna pubblicazione automatica.

Principio: **Il tuo viaggio, a modo tuo.**

## Vincoli

- Solo GET pubbliche verso `https://www.distrettolaghi.it`.
- Nessuna credenziale Drupal.
- Nessun push e nessun deploy in questa fase.
- Anagrafica soci e archivio importato fuori da `public/`.
- Staging non indicizzabile per impostazione predefinita.

## Architettura

- Frontend: Astro statico già presente, TypeScript strict.
- Interattività: JavaScript nativo, senza React, per non appesantire il progetto esistente.
- Stile: CSS esistente esteso. Tailwind non introdotto, per non alterare la homepage approvata.
- Contenuti: snapshot JSON in `data/archive/`, generati dall'importatore.
- Le pagine non interrogano Drupal a ogni visita.
- Il filtro temporale degli eventi si aggiorna nel browser, anche senza nuova importazione.

## Comandi

```bash
npm run drupal:audit
npm run drupal:import -- --sample
npm run drupal:import -- --lang=it
npm run drupal:sync
npm run drupal:events
npm run drupal:report
npm run test:events
npm run test:soci
npm run admin
npm run dev
npm run build
```

## Ambiente

- `PUBLIC_SITE_ENV`: `local` | `staging` | `production`. Default `staging`.
- `DRUPAL_ORIGIN`: default `https://www.distrettolaghi.it`.
- `PUBLIC_SITE_URL`: `https://www.lagomaggiore.it` in produzione futura.
- `LEGACY_SITE_URL`: `https://www.distrettolaghi.it`.
- `DRUPAL_BASE_URL`: origine Drupal attuale, default `https://www.distrettolaghi.it`.
- `FUTURE_DRUPAL_ORIGIN`: `https://cms.distrettolaghi.it`.
- `STAGING_URL`: `https://distretto.onrender.com`.
- Indicizzazione consentita solo se `PUBLIC_SITE_ENV=production` e `PUBLIC_ALLOW_INDEX=true`.
