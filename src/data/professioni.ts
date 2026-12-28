export type ProfessionLink = {
  title: string;
  text: string;
  href: string;
  label: string;
};

export type Profession = {
  id: string;
  label: string;
  links: ProfessionLink[];
};

export const professioni: Profession[] = [
  {
    id: "guida-turistica",
    label: "Guida Turistica",
    links: [
      {
        title: "Guide turistiche - VCO",
        text: "Elenco della Provincia del Verbano Cusio Ossola.",
        href: "https://www.provincia.verbano-cusio-ossola.it/wp-content/uploads/2026/06/pt-registro-atl-guide-20-06-2025.pdf",
        label: "Apri l'elenco",
      },
      {
        title: "Guide turistiche - Novara",
        text: "Elenco delle guide abilitate per la Provincia di Novara.",
        href: "https://www.turismonovara.it/it/filedownload?T=12&I=4",
        label: "Apri l'elenco",
      },
      {
        title: "Elenco Nazionale delle Guide Turistiche",
        text: "Consultazione ufficiale del Ministero del Turismo.",
        href: "https://www.ministeroturismo.gov.it/piattaforma-nazionale-delle-guide-turistiche/",
        label: "Apri l'elenco",
      },
    ],
  },
  {
    id: "accompagnatore-turistico",
    label: "Accompagnatore Turistico",
    links: [
      {
        title: "Accompagnatori turistici - VCO",
        text: "Elenco della Provincia del Verbano Cusio Ossola.",
        href: "https://www.provincia.verbano-cusio-ossola.it/documento_pubblico/accompagnatori-turistici/",
        label: "Apri l'elenco",
      },
      {
        title: "Accompagnatori turistici - Novara",
        text: "Elenco della Provincia di Novara.",
        href: "https://cloud-ita.municipiumapp.it/s3/20252/allegati/aree-tematiche/turismo/elencoaccompagnatori.pdf",
        label: "Apri l'elenco",
      },
    ],
  },
  {
    id: "accompagnatore-naturalistico",
    label: "Accompagnatore Naturalistico o Guida Escursionistica Ambientale",
    links: [
      {
        title: "Accompagnatori naturalistici - VCO",
        text: "Elenco della Provincia del Verbano Cusio Ossola.",
        href: "https://www.provincia.verbano-cusio-ossola.it/wp-content/uploads/2026/12/PT-Registro-ATL-AccoNat-03-12-2026.pdf",
        label: "Apri l'elenco",
      },
      {
        title: "Accompagnatori naturalistici - Novara",
        text: "Elenco della Provincia di Novara.",
        href: "https://cloud-ita.municipiumapp.it/s3/20252/allegati/aree-tematiche/turismo/elencoaccompagnatorinaturalistici.pdf",
        label: "Apri l'elenco",
      },
    ],
  },
  {
    id: "accompagnatore-equestre",
    label: "Accompagnatore di Turismo Equestre",
    links: [
      {
        title: "Accompagnatori di turismo equestre - VCO",
        text: "Elenco della Provincia del Verbano Cusio Ossola.",
        href: "https://www.provincia.verbano-cusio-ossola.it/wp-content/uploads/2026/06/pt-registro-atl-accoeq-20-10-2025.pdf",
        label: "Apri l'elenco",
      },
      {
        title: "Accompagnatori di turismo equestre - Novara",
        text: "Elenco della Provincia di Novara.",
        href: "https://municipium-images-production-autopilot.s3.eu-south-1.amazonaws.com/s3/20252/allegati/aree-tematiche/turismo/elencoaccompagnatoriequestre.pdf",
        label: "Apri l'elenco",
      },
    ],
  },
  {
    id: "accompagnatore-cicloturistico",
    label: "Accompagnatore Cicloturistico",
    links: [
      {
        title: "Accompagnatori cicloturistici - VCO",
        text: "Elenco della Provincia del Verbano Cusio Ossola.",
        href: "https://www.provincia.verbano-cusio-ossola.it/wp-content/uploads/2026/12/PT-Registro-ATL-AccoCiclo-01-12-2026.pdf",
        label: "Apri l'elenco",
      },
      {
        title: "Accompagnatori cicloturistici - Novara",
        text: "Elenco della Provincia di Novara.",
        href: "https://municipium-images-production-autopilot.s3.eu-south-1.amazonaws.com/s3/20252/allegati/aree-tematiche/turismo/elencocicloaccompagnatori.pdf",
        label: "Apri l'elenco",
      },
    ],
  },
];

export const professionProvinceCards = [
  {
    title: "Guide e accompagnatori - VCO",
    href: "https://www.provincia.verbano-cusio-ossola.it/servizio/professioni-turistiche/",
    image: "https://www.distrettolaghi.it/sites/default/files/styles/teaser_box/public/teaser-box/banner_1_580px.jpg?itok=kTZXVONd",
    imageAlt: "Guide turistiche e accompagnatori - VCO",
  },
  {
    title: "Guide e accompagnatori - NOVARA",
    href: "https://www.provincia.novara.it/it/page/professioni-turistiche",
    image: "https://www.distrettolaghi.it/sites/default/files/styles/teaser_box/public/teaser-box/banner_2_580px.jpg?itok=pXO7C4AW",
    imageAlt: "Guide turistiche e accompagnatori - NOVARA",
  },
];
