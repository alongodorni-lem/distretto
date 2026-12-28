export const TYPE_QUERY = {
  evento: {
    fields:
      "title,path,langcode,changed,status,created,body,field_data_evento,field_luogo,field_orari,field_email,field_telefono,field_sito_web,field_indirizzo,field_geolocation,field_organizzatore,field_mostra_su_esplora,metatag,field_foto,field_preview,field_comuni,field_localita,field_stagione,field_allegati",
    include: "field_preview,field_foto,field_comuni,field_localita,field_stagione",
  },
  luogo: {
    fields:
      "title,path,langcode,changed,status,created,body,field_indirizzo,field_geolocation,field_sito_web,field_email,field_telefono,field_mostra_su_esplora,metatag,field_foto,field_preview,field_comuni,field_localita,field_stagione,field_categoria,field_sottocategoria,field_tipologia_luogo",
    include: "field_preview,field_foto,field_comuni,field_localita,field_stagione,field_categoria,field_sottocategoria,field_tipologia_luogo",
  },
  percorso_outdoor: {
    fields:
      "title,path,langcode,changed,status,created,body,field_dislivello,field_lunghezza,field_geolocation,field_indirizzo,field_mostra_su_esplora,metatag,field_foto,field_preview,field_comuni,field_localita,field_stagione,field_categoria,field_sottocategoria,field_difficolta,field_durata",
    include: "field_preview,field_foto,field_comuni,field_localita,field_stagione,field_categoria,field_sottocategoria,field_difficolta,field_durata",
  },
  struttura: {
    fields:
      "title,path,langcode,changed,status,created,body,field_indirizzo,field_geolocation,field_sito_web,field_link_prenota,field_email,field_telefono,field_disabili,field_animali_ammessi,field_centro_benessere,field_piscina,field_sala_congressi,field_mostra_su_esplora,metatag,field_foto,field_preview,field_comuni,field_localita,field_tipologia_struttura,field_qualita_struttura,field_servizi_struttura",
    include: "field_preview,field_foto,field_comuni,field_localita,field_tipologia_struttura,field_qualita_struttura,field_servizi_struttura",
  },
  ispirazione: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_preview,field_localita,field_esperienze",
    include: "field_preview,field_localita",
  },
  ricetta: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_preview,field_categoria,field_sottocategoria",
    include: "field_preview,field_categoria,field_sottocategoria",
  },
  prodotto_enogastronomico: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_preview,field_categoria,field_sottocategoria",
    include: "field_preview,field_categoria,field_sottocategoria",
  },
  webcam: {
    fields: "title,path,langcode,changed,status,created,body,field_geolocation,field_remote_image,metatag,field_localita",
    include: "field_localita",
  },
  video_mediaroom: {
    fields: "title,path,langcode,changed,status,created,body,metatag",
    include: "",
  },
  monti_e_laghi_today: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_allegati",
    include: "field_allegati",
  },
  amministrazione_trasparente: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_allegati",
    include: "field_allegati",
  },
  default: {
    fields: "title,path,langcode,changed,status,created,body,metatag,field_preview",
    include: "field_preview",
  },
};

export const CONTENT_TYPES = [
  "evento",
  "luogo",
  "percorso_outdoor",
  "struttura",
  "ispirazione",
  "prodotto_enogastronomico",
  "ricetta",
  "webcam",
  "ebook",
  "article",
  "page",
  "categoria",
  "sottocategoria",
  "news_media_room",
  "foto_mediaroom",
  "video_mediaroom",
  "press_media_room",
  "monti_e_laghi_today",
  "amministrazione_trasparente",
];

export function queryFor(type) {
  return TYPE_QUERY[type] || TYPE_QUERY.default;
}
