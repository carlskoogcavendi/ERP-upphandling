import ExcelJS from "exceljs";
import {
  ASSESSMENT_AREAS,
  ASSESSMENT_VERSION,
  FREQUENCIES,
  IMPACTS,
  MATURITY_SCALE,
  type AssessmentData,
} from "./assessment.ts";
import { ANSWER_OPTIONS } from "./pricing.ts";
import { COST_DRIVERS, DEFAULT_VOLUMES, IMPLEMENTATION_PHASES, VOLUME_FIELDS, type PriceSheet, type Volumes } from "./costModel.ts";
import { BOTTLENECK_ROWS, HANDLING, OWN_PROCESS_ROWS, PROCESS_AREAS, PROCESS_AREA_NAMES } from "./processes.ts";
import { PRIORITIES, type ProjectRequirement } from "./types.ts";

const PETROL = "FF08464D";
const PETROL_LIGHT = "FFE7EFEF";
const INPUT = "FFFFF8E1";
const FONT = "Calibri";

function header(row: ExcelJS.Row) {
  row.eachCell((c) => {
    c.font = { name: FONT, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PETROL } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  row.height = 22;
}

function titleBlock(ws: ExcelJS.Worksheet, title: string, subtitle?: string) {
  ws.getCell("A1").value = title;
  ws.getCell("A1").font = { name: FONT, size: 16, bold: true, color: { argb: PETROL } };
  if (subtitle) {
    ws.getCell("A2").value = subtitle;
    ws.getCell("A2").font = { name: FONT, size: 10, color: { argb: "FF475569" } };
  }
}

function inputCell(c: ExcelJS.Cell) {
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT } };
  c.protection = { locked: false };
  c.border = { bottom: { style: "hair", color: { argb: "FFC2D6D9" } } };
}

function listValidation(c: ExcelJS.Cell, values: readonly string[]) {
  c.dataValidation = {
    type: "list",
    allowBlank: true,
    formulae: [`"${values.join(",")}"`],
    showErrorMessage: true,
    errorTitle: "Ogiltigt värde",
    error: "Välj ett värde i listan.",
  };
}

/** Lägger listor på ett dolt blad och returnerar referenser för rullistor (undviker Excels gräns på 255 tecken). */
function listSheet(wb: ExcelJS.Workbook, lists: Record<string, readonly string[]>) {
  const ws = wb.addWorksheet("_listor", { state: "hidden" });
  const refs: Record<string, string> = {};
  Object.entries(lists).forEach(([k, vals], i) => {
    const col = String.fromCharCode(65 + i);
    vals.forEach((v, r) => (ws.getCell(col + (r + 1)).value = v));
    refs[k] = "_listor!$" + col + "$1:$" + col + "$" + vals.length;
  });
  return refs;
}

function refValidation(c: ExcelJS.Cell, ref: string) {
  c.dataValidation = { type: "list", allowBlank: true, formulae: [ref], showErrorMessage: false };
}

function meta(wb: ExcelJS.Workbook, entries: Record<string, string | number>) {
  const ws = wb.addWorksheet("_meta", { state: "veryHidden" });
  for (const [k, v] of Object.entries(entries)) ws.addRow([k, v]);
}

function readMeta(wb: ExcelJS.Workbook) {
  const ws = wb.getWorksheet("_meta");
  const out: Record<string, string> = {};
  ws?.eachRow((r) => (out[String(r.getCell(1).value)] = String(r.getCell(2).value ?? "")));
  return out;
}

// ---------------------------------------------------------------- Självskattning

const AREA_NAMES = ASSESSMENT_AREAS.map((a) => a.name);

export async function buildAssessmentTemplate(project: { id: number; customer: string; name: string }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cavendi";

  // Instruktioner
  const ins = wb.addWorksheet("Instruktioner", { views: [{ showGridLines: false }] });
  ins.getColumn(1).width = 4;
  ins.getColumn(2).width = 28;
  ins.getColumn(3).width = 80;
  titleBlock(ins, "Självskattning: nuläge", `${project.customer} · ${project.name}`);
  const lines = [
    "Syftet är att få en gemensam bild av hur ni arbetar idag och var förbättringspotentialen är störst.",
    "Det tar cirka 20 till 30 minuter. Fyll i de gula fälten. Det finns inga rätt eller fel svar. Svara utifrån hur det faktiskt fungerar idag.",
    "",
    "1. Respondent: fyll i namn och roll.",
    "2. Självskattning: skatta varje påstående på skalan 1-5 nedan. Lämna tomt om du inte kan bedöma.",
    "3. Processer: ange för varje arbetsmoment om det görs manuellt, delvis automatiserat eller automatiserat, samt ungefärlig tid. Lägg till egna arbetsmoment längst ner.",
    "4. Flaskhalsar: beskriv det som bromsar er mest idag.",
    "",
    "Skicka sedan tillbaka filen till er kontakt på Cavendi. Byt gärna namn på filen men ändra inte flikarnas struktur.",
  ];
  lines.forEach((l, i) => {
    const c = ins.getCell(4 + i, 2);
    c.value = l;
    c.font = { name: FONT, size: 11 };
    ins.mergeCells(4 + i, 2, 4 + i, 3);
  });
  let r = 4 + lines.length + 1;
  ins.getCell(r, 2).value = "Skala";
  ins.getCell(r, 2).font = { name: FONT, bold: true, color: { argb: PETROL } };
  r++;
  for (const s of MATURITY_SCALE) {
    ins.getCell(r, 2).value = `${s.value}. ${s.label}`;
    ins.getCell(r, 2).font = { name: FONT, bold: true };
    ins.getCell(r, 3).value = s.description;
    r++;
  }

  // Respondent
  const rs = wb.addWorksheet("Respondent", { views: [{ showGridLines: false }] });
  rs.getColumn(1).width = 22;
  rs.getColumn(2).width = 50;
  titleBlock(rs, "Respondent");
  [["Namn", ""], ["Roll", ""], ["Avdelning", ""], ["Datum", ""]].forEach(([k], i) => {
    const row = rs.getRow(4 + i);
    row.getCell(1).value = k;
    row.getCell(1).font = { name: FONT, bold: true };
    inputCell(row.getCell(2));
  });

  // Självskattning
  const sk = wb.addWorksheet("Självskattning", { views: [{ state: "frozen", ySplit: 4, showGridLines: false }] });
  sk.columns = [{ width: 10 }, { width: 70 }, { width: 14 }, { width: 50 }];
  titleBlock(sk, "Självskattning", "Skatta från 1 (Ad hoc) till 5 (Optimerat). Se fliken Instruktioner för skalan.");
  const h = sk.getRow(4);
  h.values = ["ID", "Påstående", "Skattning 1-5", "Kommentar (valfritt)"];
  header(h);
  for (const area of ASSESSMENT_AREAS) {
    const ar = sk.addRow(["", area.name]);
    ar.getCell(2).font = { name: FONT, bold: true, color: { argb: PETROL } };
    ar.eachCell({ includeEmpty: true }, (c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PETROL_LIGHT } }));
    for (const st of area.statements) {
      const row = sk.addRow([st.id, st.text, null, ""]);
      row.getCell(1).font = { name: FONT, size: 9, color: { argb: "FF9CA3AF" } };
      row.getCell(2).alignment = { wrapText: true, vertical: "middle" };
      inputCell(row.getCell(3));
      row.getCell(3).alignment = { horizontal: "center" };
      row.getCell(3).dataValidation = {
        type: "whole",
        operator: "between",
        allowBlank: true,
        formulae: [1, 5],
        showErrorMessage: true,
        errorTitle: "Ogiltigt värde",
        error: "Ange en siffra mellan 1 och 5.",
      };
      inputCell(row.getCell(4));
      row.height = 30;
    }
  }

  const L = listSheet(wb, {
    areas: AREA_NAMES,
    processAreas: [...PROCESS_AREA_NAMES, "Övrigt"],
    handling: HANDLING,
    freq: FREQUENCIES,
    impact: IMPACTS,
  });

  // Processer
  const mp = wb.addWorksheet("Processer", { views: [{ state: "frozen", ySplit: 4, showGridLines: false }] });
  mp.columns = [{ width: 30 }, { width: 50 }, { width: 22 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 26 }, { width: 40 }];
  titleBlock(mp, "Processer", "Ange för varje arbetsmoment hur det hanteras idag. Lägg till egna arbetsmoment längst ner. Lämna rader som inte är aktuella tomma.");
  mp.getRow(4).values = ["Processområde", "Process / arbetsmoment", "Hantering", "Frekvens", "Tid per vecka (h)", "Antal personer", "System / verktyg idag", "Kommentar"];
  header(mp.getRow(4));
  mp.autoFilter = { from: "A4", to: "H4" };
  let pr = 5;
  PROCESS_AREAS.forEach((pa, i) => {
    for (const step of pa.steps) {
      const row = mp.getRow(pr++);
      row.getCell(1).value = pa.area;
      row.getCell(2).value = step;
      if (i % 2 === 1) for (const c of [1, 2]) row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: PETROL_LIGHT } };
      for (let c = 3; c <= 8; c++) inputCell(row.getCell(c));
      refValidation(row.getCell(3), L.handling);
      refValidation(row.getCell(4), L.freq);
    }
  });
  pr++;
  const own = mp.getRow(pr++);
  own.getCell(1).value = "Egna tillägg";
  own.getCell(1).font = { name: FONT, bold: true, color: { argb: PETROL } };
  for (let i = 0; i < OWN_PROCESS_ROWS; i++) {
    const row = mp.getRow(pr++);
    for (let c = 1; c <= 8; c++) inputCell(row.getCell(c));
    refValidation(row.getCell(1), L.processAreas);
    refValidation(row.getCell(3), L.handling);
    refValidation(row.getCell(4), L.freq);
  }

  // Flaskhalsar
  const fl = wb.addWorksheet("Flaskhalsar", { views: [{ state: "frozen", ySplit: 4, showGridLines: false }] });
  fl.columns = [{ width: 50 }, { width: 26 }, { width: 12 }, { width: 50 }];
  titleBlock(fl, "Upplevda flaskhalsar", "Det som bromsar verksamheten mest idag.");
  fl.getRow(4).values = ["Flaskhals", "Område", "Påverkan", "Konsekvens"];
  header(fl.getRow(4));
  for (let i = 0; i < BOTTLENECK_ROWS; i++) {
    const row = fl.getRow(5 + i);
    for (let c = 1; c <= 4; c++) inputCell(row.getCell(c));
    refValidation(row.getCell(2), L.areas);
    refValidation(row.getCell(3), L.impact);
  }

  meta(wb, { type: "cavendi-nulage", version: ASSESSMENT_VERSION, project_id: project.id });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

function cellText(c: ExcelJS.Cell): string {
  const v = c.value as unknown;
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { richText?: { text: string }[]; result?: unknown; text?: string };
    if (o.richText) return o.richText.map((t) => t.text).join("").trim();
    if (o.text) return String(o.text).trim();
    if (o.result != null) return String(o.result).trim();
  }
  return String(v).trim();
}

function cellNum(c: ExcelJS.Cell): number | null {
  const t = cellText(c).replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export async function parseAssessment(buf: ArrayBuffer | Uint8Array): Promise<{ data: AssessmentData; warnings: string[]; projectId: string | null }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as ArrayBuffer);
  const m = readMeta(wb);
  const warnings: string[] = [];
  if (m.type !== "cavendi-nulage") warnings.push("Filen saknar Cavendi-metadata, läser in efter flik- och kolumnstruktur.");

  const rs = wb.getWorksheet("Respondent");
  const sk = wb.getWorksheet("Självskattning");
  if (!sk) throw new Error("Hittar inte fliken 'Självskattning'. Är det rätt mall?");

  const respondent = {
    name: rs ? cellText(rs.getCell("B4")) : "",
    role: rs ? cellText(rs.getCell("B5")) : "",
    department: rs ? cellText(rs.getCell("B6")) : "",
    date: rs ? cellText(rs.getCell("B7")) : "",
  };
  if (!respondent.name) warnings.push("Respondentens namn saknas.");

  const known = new Set(ASSESSMENT_AREAS.flatMap((a) => a.statements.map((s) => s.id)));
  const scores: AssessmentData["scores"] = {};
  sk.eachRow((row) => {
    const id = cellText(row.getCell(1));
    if (!known.has(id)) return;
    let score = cellNum(row.getCell(3));
    if (score != null && (score < 1 || score > 5)) {
      warnings.push(`${id}: värdet ${score} ligger utanför 1-5 och ignoreras.`);
      score = null;
    }
    scores[id] = { score: score == null ? null : Math.round(score), comment: cellText(row.getCell(4)) };
  });
  const answered = Object.values(scores).filter((s) => s.score != null).length;
  if (answered === 0) warnings.push("Inga skattningar hittades.");

  const manualProcesses: AssessmentData["manualProcesses"] = [];
  const procSheet = wb.getWorksheet("Processer");
  procSheet?.eachRow((row, n) => {
    if (n < 5) return;
    const p = cellText(row.getCell(2));
    if (!p) return;
    const vals = [3, 4, 5, 6, 7, 8].map((c) => cellText(row.getCell(c)));
    if (vals.every((v) => !v)) return; // ej ifylld rad
    manualProcesses.push({
      area: cellText(row.getCell(1)),
      process: p,
      handling: vals[0],
      frequency: vals[1],
      hoursPerWeek: cellNum(row.getCell(5)),
      people: cellNum(row.getCell(6)),
      system: vals[4],
      comment: vals[5],
    });
  });
  // Äldre mallversion
  if (!procSheet)
    wb.getWorksheet("Manuella processer")?.eachRow((row, n) => {
      if (n < 5) return;
      const p = cellText(row.getCell(1));
      if (!p) return;
      manualProcesses.push({ process: p, area: cellText(row.getCell(2)), handling: "Manuellt", frequency: cellText(row.getCell(3)), hoursPerWeek: cellNum(row.getCell(4)), people: cellNum(row.getCell(5)), system: "", comment: cellText(row.getCell(6)) });
    });
  const bottlenecks: AssessmentData["bottlenecks"] = [];
  wb.getWorksheet("Flaskhalsar")?.eachRow((row, n) => {
    if (n < 5) return;
    const d = cellText(row.getCell(1));
    if (!d) return;
    bottlenecks.push({ description: d, area: cellText(row.getCell(2)), impact: cellText(row.getCell(3)), consequence: cellText(row.getCell(4)) });
  });

  return { data: { respondent, scores, manualProcesses, bottlenecks }, warnings, projectId: m.project_id ?? null };
}

// ---------------------------------------------------------------- RFI / RFP

const VENDOR_FIELDS = [
  "Leverantör (företagsnamn)",
  "Organisationsnummer",
  "Erbjuden lösning (system och version)",
  "Implementationspartner",
  "Kontaktperson",
  "E-post",
  "Telefon",
  "Antal kunder i Sverige på lösningen",
  "Antal certifierade konsulter i Sverige",
  "Referenser (minst tre)",
];

export async function buildRfx(
  kind: "RFI" | "RFP",
  project: { id: number; customer: string; name: string },
  reqs: ProjectRequirement[],
  volumes: Volumes = DEFAULT_VOLUMES,
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cavendi";
  const prioLabel = Object.fromEntries(PRIORITIES.map((p) => [p.id, p.label]));
  const title = kind === "RFI" ? "Request for Information (RFI)" : "Request for Proposal (RFP)";

  // Instruktioner
  const ins = wb.addWorksheet("Instruktioner", { views: [{ showGridLines: false }] });
  ins.getColumn(1).width = 4;
  ins.getColumn(2).width = 100;
  titleBlock(ins, `${title}, affärssystem`, `${project.customer} · ${project.name}`);
  const txt = [
    `${project.customer} genomför, med stöd av Cavendi, en ${kind === "RFI" ? "marknadsundersökning" : "upphandling"} av nytt affärssystem (ERP).`,
    "",
    "Så besvarar ni underlaget:",
    "1. Leverantörsinformation: fyll i uppgifter om er och er partner.",
    "2. Krav: välj svarsalternativ för varje krav och beskriv kortfattat hur det uppfylls.",
    `3. Prisbilaga: ange pris per kostnadsdrivare och implementation. Årskostnad räknas ut från kundens volymer.${kind === "RFI" ? " Indikativa priser räcker i detta skede." : ""}`,
    "",
    "Svarsalternativ:",
    "Standard: uppfylls i standardfunktionalitet utan konfiguration.",
    "Konfiguration: uppfylls genom inställningar/parametrar utan kodning.",
    "Anpassning: kräver utveckling eller kodanpassning.",
    "Tredjepart: uppfylls med tredjepartslösning (ange vilken).",
    "Stöds ej: kravet kan inte uppfyllas.",
    "",
    "Prioritet: Must have = obligatoriskt, Should have = viktigt, Nice to have = önskvärt.",
    "Ange SEK exklusive moms. Samtliga obligatoriska kostnader ska ingå; använd kommentarer för antaganden och undantag.",
    "Ändra inte krav-ID, flikarnas namn eller kolumnernas ordning, svaren läses in automatiskt.",
    "Fyll i de gula fälten.",
  ];
  txt.forEach((l, i) => {
    ins.getCell(4 + i, 2).value = l;
    ins.getCell(4 + i, 2).font = { name: FONT, size: 11, bold: l.endsWith(":") };
  });

  // Leverantör
  const lev = wb.addWorksheet("Leverantörsinformation", { views: [{ showGridLines: false }] });
  lev.getColumn(1).width = 34;
  lev.getColumn(2).width = 60;
  titleBlock(lev, "Leverantörsinformation");
  VENDOR_FIELDS.forEach((f, i) => {
    const row = lev.getRow(4 + i);
    row.getCell(1).value = f;
    row.getCell(1).font = { name: FONT, bold: true };
    inputCell(row.getCell(2));
    row.getCell(2).alignment = { wrapText: true };
  });
  lev.getRow(13).height = 60;

  // Krav
  const kr = wb.addWorksheet("Krav", { views: [{ state: "frozen", ySplit: 4, xSplit: 1, showGridLines: false }] });
  kr.columns = [{ width: 9 }, { width: 20 }, { width: 20 }, { width: 30 }, { width: 60 }, { width: 14 }, { width: 16 }, { width: 50 }, { width: 24 }, { width: 6, hidden: true }];
  titleBlock(kr, "Krav", `${reqs.length} krav · ${reqs.filter((r) => r.priority === "must").length} Must have`);
  kr.getRow(4).values = ["ID", "Kategori", "Underkategori", "Krav", "Beskrivning", "Prioritet", "Svar", "Beskrivning av lösning", "Referens / dokument", "_id"];
  header(kr.getRow(4));
  kr.autoFilter = { from: "A4", to: "I4" };
  const sorted = [...reqs].sort((a, b) => a.category.localeCompare(b.category, "sv") || a.subcategory.localeCompare(b.subcategory, "sv") || a.code.localeCompare(b.code));
  for (const q of sorted) {
    const row = kr.addRow([q.code, q.category, q.subcategory, q.title, q.description, prioLabel[q.priority], null, "", "", q.id]);
    row.alignment = { vertical: "top", wrapText: true };
    if (q.priority === "must") row.getCell(6).font = { name: FONT, bold: true, color: { argb: PETROL } };
    inputCell(row.getCell(7));
    listValidation(row.getCell(7), ANSWER_OPTIONS);
    inputCell(row.getCell(8));
    inputCell(row.getCell(9));
  }

  // Prisbilaga
  const pb = wb.addWorksheet("Prisbilaga", { views: [{ showGridLines: false }] });
  pb.columns = [{ width: 42 }, { width: 22 }, { width: 18 }, { width: 16 }, { width: 18 }, { width: 44 }, { width: 12, hidden: true }];
  titleBlock(pb, `Prisbilaga${kind === "RFI" ? " (indikativ)" : ""}`, "Ange SEK exklusive moms i de gula fälten. Årskostnad räknas ut från kundens volymer i avsnitt C.");
  let r = 4;
  const sectionHead = (label: string) => {
    const c = pb.getCell(r, 1);
    c.value = label;
    c.font = { name: FONT, bold: true, size: 12, color: { argb: PETROL } };
    r += 1;
  };
  // C: volymer först i minnet, så att formler kan peka på dem. Placeras längst ner.
  sectionHead("A. Implementation");
  pb.getRow(r).values = ["Fas / moment", "Antal timmar", "Timpris (SEK)", "", "Summa (SEK)", "Kommentar", "_id"];
  header(pb.getRow(r));
  r++;
  const implFirst = r;
  const phases = [...IMPLEMENTATION_PHASES, "", "", ""];
  for (const ph of phases) {
    const row = pb.getRow(r);
    row.getCell(1).value = ph || null;
    if (!ph) inputCell(row.getCell(1));
    inputCell(row.getCell(2));
    inputCell(row.getCell(3));
    row.getCell(5).value = { formula: `IFERROR(B${r}*C${r},0)` };
    row.getCell(5).numFmt = "# ##0";
    inputCell(row.getCell(6));
    row.getCell(7).value = "impl";
    r++;
  }
  const implLast = r - 1;
  const fixedRow = r;
  pb.getRow(r).getCell(1).value = "Alternativt: fast pris för hela implementationen";
  inputCell(pb.getRow(r).getCell(5));
  pb.getRow(r).getCell(5).numFmt = "# ##0";
  inputCell(pb.getRow(r).getCell(6));
  pb.getRow(r).getCell(7).value = "implFixed";
  r++;
  const implTotalRow = r;
  pb.getRow(r).getCell(1).value = "Summa implementation";
  pb.getRow(r).getCell(5).value = { formula: `IF(E${fixedRow}>0,E${fixedRow},SUM(E${implFirst}:E${implLast}))` };
  pb.getRow(r).getCell(5).numFmt = "# ##0";
  pb.getRow(r).font = { name: FONT, bold: true };
  r += 2;

  sectionHead("B. Löpande kostnader");
  pb.getRow(r).values = ["Kostnadsdrivare", "Prisenhet", "Pris per enhet (SEK)", "Volym per år", "Årskostnad (SEK)", "Kommentar / prisvillkor", "_id"];
  header(pb.getRow(r));
  r++;
  const runFirst = r;
  let group = "";
  const vols = volumes;
  for (const d of COST_DRIVERS) {
    if (d.group !== group) {
      group = d.group;
      const g = pb.getRow(r);
      g.getCell(1).value = group;
      g.getCell(1).font = { name: FONT, italic: true, color: { argb: "FF475569" } };
      r++;
    }
    const row = pb.getRow(r);
    row.getCell(1).value = d.name;
    row.getCell(2).value = d.unit;
    inputCell(row.getCell(3));
    row.getCell(4).value = d.annual(vols);
    row.getCell(4).numFmt = "# ##0";
    row.getCell(5).value = { formula: `IFERROR(C${r}*D${r},0)` };
    row.getCell(5).numFmt = "# ##0";
    inputCell(row.getCell(6));
    if (d.hint) row.getCell(6).value = null;
    row.getCell(7).value = d.id;
    r++;
  }
  for (let i = 0; i < 3; i++) {
    const row = pb.getRow(r);
    inputCell(row.getCell(1));
    inputCell(row.getCell(2));
    inputCell(row.getCell(3));
    inputCell(row.getCell(4));
    row.getCell(5).value = { formula: `IFERROR(C${r}*D${r},0)` };
    row.getCell(5).numFmt = "# ##0";
    inputCell(row.getCell(6));
    row.getCell(7).value = `other${i + 1}`;
    r++;
  }
  const runLast = r - 1;
  const runTotalRow = r;
  pb.getRow(r).getCell(1).value = "Summa löpande kostnad per år";
  pb.getRow(r).getCell(5).value = { formula: `SUM(E${runFirst}:E${runLast})` };
  pb.getRow(r).getCell(5).numFmt = "# ##0";
  pb.getRow(r).font = { name: FONT, bold: true };
  r += 2;

  sectionHead("Sammanställning");
  const sumRows: [string, string][] = [
    ["Implementation (engång)", `E${implTotalRow}`],
    ["Löpande kostnad per år", `E${runTotalRow}`],
    ["Total kostnad 5 år", `E${implTotalRow}+5*E${runTotalRow}`],
  ];
  for (const [l, f] of sumRows) {
    pb.getRow(r).getCell(1).value = l;
    pb.getRow(r).getCell(5).value = { formula: f };
    pb.getRow(r).getCell(5).numFmt = "# ##0";
    pb.getRow(r).font = { name: FONT, bold: l.startsWith("Total") };
    r++;
  }
  r++;

  sectionHead(`C. Basfakta om ${project.customer} (volymer)`);
  pb.getRow(r).values = ["Volymdrivare", "Volym", "Enhet"];
  header(pb.getRow(r));
  r++;
  for (const f of VOLUME_FIELDS) {
    pb.getRow(r).values = [f.label, vols[f.key], f.unit];
    pb.getRow(r).getCell(2).numFmt = "# ##0";
    r++;
  }

  meta(wb, {
    type: "cavendi-rfx",
    kind,
    project_id: project.id,
    generated_at: new Date().toISOString(),
    requirement_ids: sorted.map((x) => x.id).join(","),
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export interface ParsedRfx {
  kind: "RFI" | "RFP";
  projectId: string | null;
  vendorInfo: Record<string, string>;
  answers: Record<number, { answer: string; comment: string }>;
  price: PriceSheet;
  warnings: string[];
}

/** Läser in en leverantörs ifyllda RFI/RFP. */
export async function parseRfx(buf: ArrayBuffer | Uint8Array, reqsByCode: Map<string, number>): Promise<ParsedRfx> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as ArrayBuffer);
  const m = readMeta(wb);
  const warnings: string[] = [];
  if (m.type !== "cavendi-rfx") warnings.push("Filen saknar Cavendi-metadata. Läser in efter flik- och kolumnstruktur.");
  const kind = m.kind === "RFI" ? "RFI" : "RFP";

  const vendorInfo: Record<string, string> = {};
  const lev = wb.getWorksheet("Leverantörsinformation");
  VENDOR_FIELDS.forEach((f, i) => {
    const v = lev ? cellText(lev.getCell(4 + i, 2)) : "";
    if (v) vendorInfo[f] = v;
  });

  const answers: ParsedRfx["answers"] = {};
  const kr = wb.getWorksheet("Krav");
  if (!kr) throw new Error("Hittar inte fliken 'Krav'. Är det rätt underlag?");
  const valid = new Set<string>(ANSWER_OPTIONS);
  let unknown = 0;
  kr.eachRow((row, n) => {
    if (n < 5) return;
    const code = cellText(row.getCell(1));
    const hid = cellNum(row.getCell(10));
    const id = hid ?? reqsByCode.get(code);
    if (!id) return;
    let answer = cellText(row.getCell(7));
    const match = [...valid].find((o) => o.toLowerCase() === answer.toLowerCase());
    if (answer && !match) unknown++;
    answer = match ?? "";
    answers[id] = { answer, comment: cellText(row.getCell(8)) };
  });
  if (unknown) warnings.push(`${unknown} svar hade ett okänt svarsalternativ och lästes in som obesvarade.`);
  const unanswered = Object.values(answers).filter((a) => !a.answer).length;
  if (unanswered) warnings.push(`${unanswered} krav saknar svar.`);

  const price: PriceSheet = { prices: {}, comments: {}, implementation: [], implementationFixed: null };
  const pb = wb.getWorksheet("Prisbilaga");
  if (!pb) warnings.push("Fliken 'Prisbilaga' saknas, ingen prisbild inläst.");
  pb?.eachRow((row) => {
    const id = cellText(row.getCell(7));
    if (!id || id === "_id") return;
    if (id === "impl") {
      const phase = cellText(row.getCell(1));
      const hours = cellNum(row.getCell(2));
      const rate = cellNum(row.getCell(3));
      if (phase && (hours || rate)) price.implementation.push({ phase, hours, rate, comment: cellText(row.getCell(6)) });
    } else if (id === "implFixed") {
      price.implementationFixed = cellNum(row.getCell(5));
    } else {
      const p = cellNum(row.getCell(3));
      if (p != null) price.prices[id] = p;
      const c = cellText(row.getCell(6));
      if (c) price.comments![id] = c;
    }
  });
  return { kind, projectId: m.project_id ?? null, vendorInfo, answers, price, warnings };
}
