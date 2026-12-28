# Problemi

## Aperti

- `GET /it/jsonapi/node/evento` senza selezione campi: HTTP 500, route `jsonapi.node--evento.field_impagina.relationship.get` inesistente.
- `regole.mjs` e `test.mjs` non trovati. Logica eventi ricostruita dal prompt.
- 87 soci su 139 non hanno un sito nell'anagrafica. Nessun URL inventato.
- `segnalazioni.json` è un array vuoto.
- Le sitemap contengono URL `http://default/node/...` e `/node/` senza alias. Da registrare, non da trasformare in pagine inventate.
- Campo annullamento evento non individuato in JSON:API. Gli eventi non vengono marcati come annullati senza un dato verificato.
- Desy/MAIA è presente sul sito ufficiale. La chiave pubblica non è stata copiata nel clone. Il componente resta disattivato finché non arriva una configurazione autorizzata.
- 65 URL della sitemap italiana non coincidono con gli alias importati, tra cui `/it`, alcuni `/node/` e diverse schede ospitalità. Vanno verificati uno per uno, senza inventare contenuti.
- La build statica di circa 8000 schede è lenta, nell'ordine di mezzo secondo a pagina.

## Risolti

- Campione `prova.mjs`: evento e luogo leggibili con `fields[...]=title,path,langcode`.
- `field_data_evento` disponibile come `value` / `end_value`.
- Filtro JSON:API su `field_data_evento.end_value` funzionante.
- Include di `field_preview`, `field_comuni`, `field_localita` funzionante sugli eventi con sparse fieldset.
