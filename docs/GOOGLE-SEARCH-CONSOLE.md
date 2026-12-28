# Google Search Console — migrazione lagomaggiore.it

Queste operazioni si eseguono solo dopo il cutover reale. Oggi non si cambia proprietà, DNS o dominio.

## Prima del cambio

1. Esportare query, pagine e copertura da Search Console di `distrettolaghi.it`.
2. Conservare `docs/REDIRECT-MAP.csv` come riferimento pagina per pagina.
3. Tenere `distretto.onrender.com` fuori dall'indice.
4. Preparare la sitemap di produzione `https://www.lagomaggiore.it/sitemap.xml` senza inviarla.

## Al cutover

1. Verificare che ogni URL storico risponda con un solo 301 verso lo stesso percorso su `https://www.lagomaggiore.it`.
2. Verificare canonical, hreflang e assenza di `noindex` sul nuovo dominio di produzione.
3. Aggiungere la proprietà `https://www.lagomaggiore.it`.
4. Inviare la sitemap di produzione.
5. Usare lo strumento Cambio di indirizzo dalla proprietà `distrettolaghi.it` verso `lagomaggiore.it` solo quando i 301 sono stabili.
6. Controllare 404, soft 404, redirect multipli e canonical errati con `npm run migration:verify -- --http --base=https://www.lagomaggiore.it`.

## Controlli da non saltare

- Nessuna pagina storica deve arrivare alla homepage.
- Gli alias `/en`, `/fr`, `/de` devono restare raggiungibili.
- I PDF e le immagini storiche devono continuare a rispondere.
- Search Console del vecchio dominio va monitorata finché i 301 non risultano sostituiti nell'indice.
