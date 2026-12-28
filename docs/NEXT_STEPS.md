# Prossimi passi

1. Verifica visiva del committente su `http://127.0.0.1:4324` oppure sulla preview `http://127.0.0.1:4325`.
2. Controllare i 65 URL italiani della sitemap non allineati agli alias importati.
3. Confermare in redazione le eventuali proposte dirette dei soci. Oggi `segnalazioni.json` è vuoto.
4. Completare i 87 siti mancanti nell'anagrafica, senza inventare URL.
5. Importare le traduzioni quando l'italiano è approvato.
6. Attivare Desy solo con una configurazione autorizzata, senza copiare chiavi nel repository.
7. Pubblicare su Render solo dopo la verifica. Serve includere `data/archive` nella build oppure rigenerarlo in CI, perché la cartella non è versionata.
