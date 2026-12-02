// Standardiserad processlista för självskattningen (ekonomiflödet). Utkast att justera.

export const HANDLING = ["Manuellt", "Delvis automatiserat", "Automatiserat", "Ej aktuellt"] as const;

export interface ProcessArea {
  area: string;
  steps: string[];
}

export const PROCESS_AREAS: ProcessArea[] = [
  {
    area: "Order till betalning",
    steps: [
      "Upplägg av ny kund",
      "Kreditbedömning och kreditlimit",
      "Offert",
      "Orderregistrering",
      "Orderbekräftelse",
      "Prissättning och rabatter",
      "Fakturering",
      "Kreditfakturor och reklamationer",
      "Avtals- och abonnemangsfakturering",
      "Inbetalningar och avprickning",
      "Påminnelser och inkasso",
      "Avstämning av kundreskontra",
    ],
  },
  {
    area: "Inköp till betalning",
    steps: [
      "Upplägg av ny leverantör",
      "Inköpsanmodan och godkännande",
      "Beställning",
      "Godsmottagning",
      "Mottagning och tolkning av leverantörsfakturor",
      "Kontering av leverantörsfakturor",
      "Attest av leverantörsfakturor",
      "Matchning mot order och inleverans",
      "Betalningsförslag och utbetalning",
      "Avstämning av leverantörsreskontra",
    ],
  },
  {
    area: "Redovisning och bokslut",
    steps: [
      "Löpande bokföring och manuella verifikationer",
      "Bankavstämning",
      "Periodiseringar",
      "Anläggningsregister och avskrivningar",
      "Avstämning av balanskonton",
      "Koncerninterna transaktioner",
      "Valutaomräkning",
      "Månadsbokslut",
      "Årsbokslut och årsredovisning",
      "Koncernkonsolidering",
    ],
  },
  {
    area: "Moms och skatt",
    steps: [
      "Momsdeklaration",
      "Periodisk sammanställning (EU)",
      "Arbetsgivardeklaration",
      "Preliminärskatt och skattedeklaration",
      "Intrastat och statistikrapportering",
    ],
  },
  {
    area: "Lön och personal",
    steps: [
      "Tidrapportering",
      "Frånvaro och semester",
      "Lönekörning",
      "Bokföring av lön",
      "Utlägg och reseräkningar",
      "Semesterlöneskuld och periodisering av personalkostnader",
    ],
  },
  {
    area: "Lager och kalkyl",
    steps: ["Lagervärdering", "Inventering och inventeringsdifferenser", "Produktkalkyl och självkostnad", "Avstämning lager mot huvudbok"],
  },
  {
    area: "Projekt",
    steps: ["Projektupplägg och budget", "Projektuppföljning", "Projektfakturering", "Upparbetning och vinstavräkning"],
  },
  {
    area: "Likviditet och betalningar",
    steps: ["Likviditetsplanering", "Bankfiler och betalningsflöden", "Kort och kassa", "Valutahantering"],
  },
  {
    area: "Budget, prognos och rapportering",
    steps: ["Budget", "Prognos", "Månadsrapport till ledning", "Styrelserapport", "Uppföljning av nyckeltal", "Ad hoc-analyser"],
  },
  {
    area: "Masterdata",
    steps: ["Kontoplan och dimensioner", "Underhåll av kund- och leverantörsregister", "Underhåll av artikelregister"],
  },
];

export const PROCESS_AREA_NAMES = PROCESS_AREAS.map((a) => a.area);
export const OWN_PROCESS_ROWS = 25;
export const BOTTLENECK_ROWS = 400;
