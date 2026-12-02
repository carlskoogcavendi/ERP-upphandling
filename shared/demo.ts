// Demoprojekt med fiktiv testdata.
import { ASSESSMENT_AREAS, type AssessmentData } from "./assessment.ts";

export const DEMO_PROJECT = {
  name: "ERP-upphandling 2027",
  customer: "Nordkomponent AB (demo)",
  description: "Demoprojekt med testdata. Tillverkande bolag, ca 120 anställda, två lager, nuvarande affärssystem från 2009.",
};

export const DEMO_NEED_CODES = ["B-001", "B-002", "B-004", "B-007", "B-011", "B-012", "B-013", "B-016", "B-017", "B-020", "B-021", "B-025", "B-027", "B-028", "B-029", "B-031", "B-032", "B-036"];

function demoResponse(name: string, role: string, dept: string, bias: Record<string, number>, seed: number): AssessmentData {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const scores: AssessmentData["scores"] = {};
  for (const area of ASSESSMENT_AREAS) {
    for (const st of area.statements) {
      const base = bias[area.id] ?? 2.5;
      const v = Math.max(1, Math.min(5, Math.round(base + (rnd() - 0.5) * 1.6)));
      scores[st.id] = { score: v, comment: "" };
    }
  }
  return {
    respondent: { name, role, department: dept, date: "2026-11-20" },
    scores,
    manualProcesses: [],
    bottlenecks: [],
  };
}

export function demoResponses(): { filename: string; data: AssessmentData }[] {
    const r1 = demoResponse("Anna Lindqvist", "Ekonomichef", "Ekonomi", { EKO: 2.3, INK: 2.6, LAG: 2.2, FSG: 3, PRD: 2.4, RAP: 1.6, INT: 1.8, DAT: 2.2, ANV: 2.4 }, 7);
    r1.manualProcesses = [
      { process: "Bankavstämning", area: "Redovisning och bokslut", handling: "Manuellt", frequency: "Månadsvis", hoursPerWeek: 6, people: 2, system: "Excel", comment: "" },
      { process: "Månadsrapport till ledning", area: "Budget, prognos och rapportering", handling: "Manuellt", frequency: "Månadsvis", hoursPerWeek: 4, people: 1, comment: "Data från tre system" },
      { process: "Kontering av leverantörsfakturor", area: "Inköp till betalning", handling: "Manuellt", frequency: "Dagligen", hoursPerWeek: 8, people: 2, comment: "" },
    ];
    r1.bottlenecks = [
      { description: "Bokslut tar 12 arbetsdagar", area: "Ekonomi & redovisning", impact: "Hög", consequence: "Sen styrinformation till ledningen" },
      { description: "Ingen gemensam definition av täckningsbidrag", area: "Rapportering & analys", impact: "Medel", consequence: "Olika siffror i olika rapporter" },
    ];
    const r2 = demoResponse("Jonas Berg", "Lager- och logistikchef", "Logistik", { EKO: 2.8, INK: 2.3, LAG: 1.7, FSG: 2.6, PRD: 2.2, RAP: 2.1, INT: 1.9, DAT: 1.8, ANV: 2.1 }, 13);
    r2.manualProcesses = [
      { process: "Plocklistor skrivs ut och bockas av för hand", area: "Övrigt", handling: "Manuellt", frequency: "Dagligen", hoursPerWeek: 15, people: 6, comment: "" },
      { process: "Inventering och inventeringsdifferenser", area: "Lager och kalkyl", handling: "Manuellt", frequency: "Kvartalsvis", hoursPerWeek: 3, people: 4, comment: "" },
      { process: "Fraktsedlar skapas i transportörens portal", area: "Övrigt", handling: "Manuellt", frequency: "Dagligen", hoursPerWeek: 5, people: 2, comment: "Dubbelregistrering" },
    ];
    r2.bottlenecks = [
      { description: "Lagersaldon stämmer inte, restorder och akutköp", area: "Lager & logistik", impact: "Hög", consequence: "Försenade leveranser till kund" },
      { description: "Artikelregister med dubbletter", area: "Data & masterdata", impact: "Medel", consequence: "Fel artiklar plockas" },
    ];
    const r3 = demoResponse("Sara Holm", "IT-ansvarig", "IT", { EKO: 2.6, INK: 2.6, LAG: 2.3, FSG: 2.8, PRD: 2.5, RAP: 2.2, INT: 1.5, DAT: 2.4, ANV: 2.0 }, 21);
    r3.manualProcesses = [
      { process: "Orderregistrering", area: "Order till betalning", handling: "Manuellt", frequency: "Dagligen", hoursPerWeek: 3, people: 1, system: "Filexport från webbshop", comment: "Går ofta sönder" },
    ];
    r3.bottlenecks = [
      { description: "Punkt-till-punkt-integrationer utan dokumentation", area: "Integrationer & IT", impact: "Hög", consequence: "Sårbart och dyrt att förändra" },
      { description: "Nuvarande system får inga uppdateringar efter 2027", area: "Integrationer & IT", impact: "Hög", consequence: "Säkerhets- och supportrisk" },
    ];
    return [
      { filename: "nulage_ekonomi.xlsx", data: r1 },
      { filename: "nulage_logistik.xlsx", data: r2 },
      { filename: "nulage_it.xlsx", data: r3 },
    ];
}

// ---------------------------------------------------------------- Steg 3 (demo)
import type { ProjectRequirement, VendorStatus } from "./types.ts";

/** Leverantörer i demoprojektet och deras status. */
export const DEMO_VENDORS: [string, VendorStatus][] = [
  ["Visma Net", "short"],
  ["Xledger", "short"],
  ["Unit4 ERPx", "short"],
  ["Microsoft Dynamics 365 Business Central", "long"],
  ["Visma Control Edge", "long"],
  ["Fortnox", "out"],
];

/** TESTDATA: påhittade RFP-svar per krav, deterministiska per leverantör. */
export function demoRfxAnswers(reqs: ProjectRequirement[], vendorName: string) {
  const strength: Record<string, number> = { "Visma Net": 0.78, Xledger: 0.82, "Unit4 ERPx": 0.86 };
  const base = strength[vendorName] ?? 0.7;
  let seed = [...vendorName].reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const out: Record<number, { answer: string; comment: string }> = {};
  for (const r of reqs) {
    const x = rnd() * (r.category.startsWith("Leverantör") ? 0.9 : 1);
    const answer = x < base * 0.55 ? "Standard" : x < base * 0.85 ? "Konfiguration" : x < base ? "Tredjepart" : x < base + 0.12 ? "Anpassning" : "Stöds ej";
    out[r.id] = { answer, comment: "TESTDATA" };
  }
  return out;
}
