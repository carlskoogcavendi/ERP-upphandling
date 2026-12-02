// Självskattning: nuläge. Delas av server (Excel-generering/inläsning) och klient (visning/presentation).
// Skala 1-5 per påstående. Medelvärde per område ger mognadsprofil.

export const ASSESSMENT_VERSION = "2026.2";

export const MATURITY_SCALE = [
  { value: 1, label: "Ad hoc", description: "Manuellt, personberoende, ingen gemensam struktur" },
  { value: 2, label: "Delvis strukturerat", description: "Vissa rutiner finns men tillämpas olika" },
  { value: 3, label: "Definierat", description: "Gemensamma processer och system, viss manuell hantering" },
  { value: 4, label: "Integrerat", description: "Systemstött, integrerat och uppföljt" },
  { value: 5, label: "Optimerat", description: "Automatiserat, datadrivet och kontinuerligt förbättrat" },
] as const;

export interface AssessmentArea {
  id: string;
  name: string;
  statements: { id: string; text: string }[];
}

export const ASSESSMENT_AREAS: AssessmentArea[] = [
  {
    id: "EKO",
    name: "Ekonomi & redovisning",
    statements: [
      { id: "EKO-1", text: "Månadsbokslutet genomförs snabbt och med få manuella avstämningar" },
      { id: "EKO-2", text: "Leverantörsfakturor hanteras digitalt från mottagning till betalning" },
      { id: "EKO-3", text: "Budget och prognos tas fram i ett gemensamt verktyg kopplat till utfall" },
    ],
  },
  {
    id: "INK",
    name: "Inköp & leverantörer",
    statements: [
      { id: "INK-1", text: "Inköpsbehov, beställning och godsmottagning hanteras i ett och samma flöde" },
      { id: "INK-2", text: "Vi har god överblick över avtal, priser och leverantörsprestanda" },
    ],
  },
  {
    id: "LAG",
    name: "Lager & logistik",
    statements: [
      { id: "LAG-1", text: "Lagersaldon i systemet stämmer med verkligheten" },
      { id: "LAG-2", text: "Plock, pack och leverans är systemstött (t.ex. skanning, plocklistor)" },
      { id: "LAG-3", text: "Påfyllnad och säkerhetslager styrs av data snarare än magkänsla" },
    ],
  },
  {
    id: "FSG",
    name: "Försäljning & kund",
    statements: [
      { id: "FSG-1", text: "Order registreras en gång och flödar automatiskt till leverans och faktura" },
      { id: "FSG-2", text: "Prissättning, rabatter och avtal hanteras konsekvent i systemet" },
    ],
  },
  {
    id: "PRD",
    name: "Produktion & planering",
    statements: [
      { id: "PRD-1", text: "Produktionsplaneringen tar hänsyn till kapacitet och materialtillgång" },
      { id: "PRD-2", text: "Vi följer upp utfall (tid, material, kassation) per order i realtid" },
    ],
  },
  {
    id: "RAP",
    name: "Rapportering & analys",
    statements: [
      { id: "RAP-1", text: "Ledningen har tillgång till aktuella nyckeltal utan manuellt Excel-arbete" },
      { id: "RAP-2", text: "Det finns en gemensam definition av centrala nyckeltal" },
    ],
  },
  {
    id: "INT",
    name: "Integrationer & IT",
    statements: [
      { id: "INT-1", text: "Våra system är integrerade och data behöver inte föras över manuellt" },
      { id: "INT-2", text: "Systemlandskapet är dokumenterat och har tydlig förvaltning" },
    ],
  },
  {
    id: "DAT",
    name: "Data & masterdata",
    statements: [
      { id: "DAT-1", text: "Artikel-, kund- och leverantörsregister är korrekta och har tydliga ägare" },
      { id: "DAT-2", text: "Vi litar på datan i våra system när vi fattar beslut" },
    ],
  },
  {
    id: "ANV",
    name: "Användare & arbetssätt",
    statements: [
      { id: "ANV-1", text: "Nuvarande system är enkla att använda och stödjer det dagliga arbetet" },
      { id: "ANV-2", text: "Kunskap om system och processer är inte beroende av enskilda personer" },
    ],
  },
];

export const FREQUENCIES = ["Dagligen", "Veckovis", "Månadsvis", "Kvartalsvis", "Årligen"] as const;
export const IMPACTS = ["Låg", "Medel", "Hög"] as const;

export interface ManualProcess {
  process: string;
  area: string;
  /** Manuellt / Delvis automatiserat / Automatiserat / Ej aktuellt */
  handling?: string;
  system?: string;
  frequency: string;
  hoursPerWeek: number | null;
  people: number | null;
  comment: string;
}

/** Arbetsmoment som görs helt eller delvis manuellt (rader utan angiven hantering räknas som manuella). */
export function isManual(m: ManualProcess) {
  return !m.handling || /^manuellt|^delvis/i.test(m.handling);
}

export interface Bottleneck {
  description: string;
  area: string;
  impact: string;
  consequence: string;
}

export interface AssessmentData {
  respondent: { name: string; role: string; department: string; date: string };
  scores: Record<string, { score: number | null; comment: string }>;
  manualProcesses: ManualProcess[];
  bottlenecks: Bottleneck[];
}

export function areaAverages(responses: AssessmentData[]) {
  return ASSESSMENT_AREAS.map((area) => {
    const perRespondent: number[] = [];
    for (const r of responses) {
      const vals = area.statements
        .map((s) => r.scores[s.id]?.score)
        .filter((v): v is number => typeof v === "number");
      if (vals.length) perRespondent.push(vals.reduce((a, b) => a + b, 0) / vals.length);
    }
    const avg = perRespondent.length ? perRespondent.reduce((a, b) => a + b, 0) / perRespondent.length : null;
    return {
      id: area.id,
      name: area.name,
      avg,
      min: perRespondent.length ? Math.min(...perRespondent) : null,
      max: perRespondent.length ? Math.max(...perRespondent) : null,
      n: perRespondent.length,
    };
  });
}
