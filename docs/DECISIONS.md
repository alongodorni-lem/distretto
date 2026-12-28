# Decisioni

## D1 — Evolvere il progetto Astro esistente
Il repository è già un sito Astro statico pubblicato come anteprima. Non è stato creato un secondo progetto in `frontend/`, anche se `CURSOR.md` lo suggeriva. Questo prompt prevale e chiede di conservare la homepage.

## D2 — Snapshot JSON invece di SSR
Render attuale è un sito statico. L'archivio JSON è compatibile con quel deploy e non dipende dal filesystem temporaneo se i file vengono versionati o rigenerati in build. PostgreSQL resta un passaggio successivo.

## D3 — Niente React e niente Tailwind in questa fase
La homepage approvata usa CSS proprio. Le interazioni richieste (stagione, preferenze, preferiti, filtri data) sono realizzabili in JavaScript nativo.

## D4 — Alias Drupal, non slug ricreati
L'alias JSON:API arriva senza prefisso lingua, ad esempio `/eventi/...`. L'URL pubblico del clone è `/it` + alias. Non si traducono gli slug.

## D5 — Eventi senza `field_impagina`
La raccolta eventi completa risponde HTTP 500. L'import usa una selezione esplicita di campi e include solo relazioni verificate.

## D6 — Filtro date nel browser
Un sito statico non può ricalcolare "oggi" a ogni deploy. Ogni evento espone data di inizio e fine; il filtro a 30 giorni gira in `Europe/Rome` lato client e anche in build per gli elenchi iniziali.

## D7 — Soci
139 soci, 58 Comuni. Nessuna attribuzione diretta senza segnalazione confermata. `segnalazioni.json` è vuoto: nessuna proposta diretta viene inventata. Il Comune socio è indicato solo come territorio.

## D8 — File assenti
`regole.mjs` e `test.mjs` non sono presenti né negli archivi né nelle cartelle cercate. Le regole eventi del prompt sono implementate in `scripts/lib/event-rules.mjs` e coperte da `scripts/test-events.mjs`.

## D9 — Admin solo in locale
Il pannello ascolta su `127.0.0.1` e non entra nella build pubblica.

## D10 — Nessun deploy
Il commit resta locale sul ramo `sviluppo-portale`. La pubblicazione su Render avverrà solo dopo verifica del committente.
