# Risultati test

Eseguiti il 28 dicembre 2026.

| Controllo | Esito |
| --- | --- |
| `npm run test:events` | superato |
| `npm run test:soci` | 8 test superati |
| `npm run drupal:audit` | 19 tipologie leggibili con la selezione campi corretta |
| Import italiano | 8059 contenuti, 0 errori nell'ultimo giro |
| Homepage locale | caricata, hero con etichette invertite |
| `/it/eventi` | 92 eventi in corso o futuri |
| Scheda evento | `/it/eventi/baveno-mostra-fuoco-alle-polveri` |
| Preferiti | salvataggio in localStorage verificato |
| Mobile 390 px | homepage senza overflow orizzontale dopo la correzione header |
| `npm run build` | completata: 12 pagine Astro + 8051 schede generate |
| Preview `127.0.0.1:4325` | home 200, eventi 200, scheda 200, percorso inesistente 404 |

Non eseguiti in questa sessione: confronto pixel delle larghezze 375, 768, 1024, 1440 e 1920; audit accessibilità automatico completo; importazione inglese, francese e tedesca.
