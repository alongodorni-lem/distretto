# Rollback della migrazione di dominio

Il rollback serve solo dopo un cutover reale. In questa fase non c'è nulla da invertire su DNS, Drupal o Cloudflare.

## Principio

Ripristinare il comportamento precedente: `www.distrettolaghi.it` torna a servire Drupal, `lagomaggiore.it` può tornare al redirect attuale, Render resta staging noindex.

## Passi

1. Disattivare le route del Worker sulle zone pubbliche.
2. Ripristinare i record DNS precedenti di `distrettolaghi.it` e `www.distrettolaghi.it` verso Drupal.
3. Ripristinare il redirect attuale di `lagomaggiore.it` verso `distrettolaghi.it`, se era quello in uso.
4. Lasciare `distretto.onrender.com` noindex.
5. Non cancellare Drupal e non cambiare gli alias.
6. In Search Console, sospendere il cambio di indirizzo e reinviare la sitemap storica se il vecchio dominio torna a essere canonico.
7. Rieseguire `npm run migration:verify -- --legacy` su un campione di URL.

## Cosa conservare

- `.env` locale con i cinque URL di dominio
- `docs/REDIRECT-MAP.csv`
- snapshot `data/archive/`
- Worker non pubblicato, utile per un secondo tentativo

## Cosa non fare durante il rollback

- Non reindirizzare le pagine interne alla homepage.
- Non spegnere l'origine Drupal.
- Non cancellare i 301 prima di aver ripristinato il DNS, per evitare buchi temporanei senza piano.
