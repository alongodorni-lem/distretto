# Report finale

## 1. Stato complessivo
Il clone locale è navigabile. La homepage approvata è stata conservata. Drupal non è stato modificato. Nessun deploy è stato eseguito.

## 2. Funzionalità implementate
- Importazione JSON:API in sola lettura, con snapshot locale.
- Elenchi eventi, luoghi, esperienze, ospitalità e webcam.
- Schede dettaglio sugli alias Drupal.
- Filtro eventi: in corso, futuri, appena conclusi, esclusione oltre 30 giorni.
- Selettore Autunno-Inverno / Primavera-Estate.
- Preferenze senza registrazione.
- Il mio viaggio in localStorage.
- Ricerca locale.
- Indicazione dei Comuni soci come territorio.
- Redazione locale protetta da ascolto su localhost e token.
- Desy predisposto e disattivato.
- noindex e nofollow.

## 3. Contenuti recuperati
Importazione italiana del 28 dicembre 2026 da `https://www.distrettolaghi.it/it/jsonapi`. Totale 8059 contenuti pubblicati.

## 4. Contenuti per tipologia
- evento: 5524
- luogo: 162
- percorso_outdoor: 140
- struttura: 954
- ispirazione: 10
- prodotto_enogastronomico: 5
- ricetta: 24
- webcam: 28
- ebook: 36
- article: 37
- page: 27
- categoria: 4
- sottocategoria: 14
- news_media_room: 329
- foto_mediaroom: 50
- video_mediaroom: 16
- press_media_room: 183
- monti_e_laghi_today: 428
- amministrazione_trasparente: 88

## 5. Eventi attivi
Al 28 dicembre 2026, fuso Europe/Rome:
- in corso: 51
- futuri: 41
- visibili in navigazione: 92

## 6. Eventi esclusi
- appena conclusi, solo nella sezione dedicata: 143
- conclusi da oltre 30 giorni: 5286
- senza date valide: 3

## 7. Soci
139 soci, di cui 58 Comuni. Nessuna proposta diretta confermata, perché `segnalazioni.json` è vuoto. I contenuti con Comune socio sono etichettati solo come territorio.

## 8. Collegamenti esterni
Nei tipi turistici principali, 5398 contenuti su 6818 hanno almeno un sito o un link di prenotazione proveniente da Drupal. 52 soci su 139 hanno un sito in anagrafica. Nessun URL è stato inventato.

## 9. Copertura URL
Sitemap italiana distinta: 6515 URL. Alias importati coincidenti nel confronto esatto: 6450. Non coincidenti: 65, inclusi `/it`, alcuni `/node/` e diverse schede di ospitalità.

## 10. Problemi Drupal
- La raccolta eventi senza selezione campi risponde HTTP 500 per `field_impagina`.
- `field_data_evento` è disponibile e usato come data di inizio e fine.
- Alcuni alias contengono caratteri codificati o slash aggiuntivi.

## 11. Funzionalità ancora da completare
- Traduzioni EN/FR/DE.
- Conferme editoriali delle attribuzioni ai soci.
- Statistiche reali: non esistono ancora e non sono state simulate.
- Attivazione Desy.
- Confronto SEO campo per campo con l'HTML Drupal.
- Pagine tematiche GEO, da generare solo con contenuti sufficienti.

## 12. Test
Vedi `docs/TEST_RESULTS.md`. I test eventi e soci sono stati eseguiti e superati. La preview locale risponde.

## 13. Build
`npm run build` completata. Astro genera le pagine di servizio. Le 8051 schede sono generate da `scripts/build-details.mjs`, perché la build Astro su questo ambiente si interrompe oltre circa 500 pagine.

## 14. URL locale
- Sviluppo: http://127.0.0.1:4324
- Preview della build: http://127.0.0.1:4325
- Redazione locale: `npm run admin`, poi http://127.0.0.1:4330/?token=locale

## 15. Pubblicazione su Render
Non eseguita. Quando sarà autorizzata:
1. Rigenerare `data/archive` oppure includerlo nell'artefatto, perché non è in git.
2. Build: `npm ci && npm run build`.
3. Publish directory: `dist`.
4. Mantenere header `X-Robots-Tag: noindex, nofollow`.
5. Mantenere il rewrite `/ddl/*` verso il sito ufficiale per il meteo.

## 16. Variabili di ambiente
- `PUBLIC_SITE_ENV=staging` in anteprima.
- `PUBLIC_ALLOW_INDEX=true` solo in futura produzione.
- `DRUPAL_ORIGIN=https://www.distrettolaghi.it`
- `PUBLIC_SITE_URL` con l'URL del clone.
- `PUBLIC_DESY_ENABLED` resta non impostata finché Desy non è autorizzato.
- `ADMIN_TOKEN` solo per la redazione locale.

## 17. Attività per il manutentore Drupal
- Ripristinare la route JSON:API `field_impagina` degli eventi, oppure confermare che la selezione campi è la modalità supportata.
- Verificare gli URL sitemap che non hanno un alias JSON:API corrispondente.
- Non è richiesta alcuna modifica per far funzionare il clone in lettura.

## 18. Decisioni autonome
Vedi `docs/DECISIONS.md`. In sintesi: evoluzione del progetto Astro esistente, snapshot JSON, niente React/Tailwind, filtro date nel browser, nessuna attribuzione socio non confermata, nessun deploy.

## 19. Prossime attività
Vedi `docs/NEXT_STEPS.md`.
