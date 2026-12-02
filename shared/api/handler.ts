// Hela API:t. Körs både på servern (data i fil) och i förhandsvisningen (data i webbläsaren).
// Lagring och AI kopplas in via initApi().
import { NEEDS_TSV, REQS_TSV } from "../seed-data.ts";
import { DEMO_NEED_CODES, DEMO_PROJECT, DEMO_VENDORS, demoResponses, demoRfxAnswers } from "../demo.ts";
import { buildAssessmentTemplate, buildRfx, parseAssessment, parseRfx } from "../excel.ts";
import { SCHEMA, SYSTEM, buildContext, normalizeSuggestions } from "../aiPrompt.ts";
import { DIM_SCHEMA, DIM_SYSTEM, buildDimContext } from "../aiDimensions.ts";
import { DEFAULT_VOLUMES, VOLUME_FIELDS, type PriceSheet, type Volumes } from "../costModel.ts";
import { STANDARD_DIMENSIONS, VENDOR_SEED, defaultDimensionFor } from "../vendors-seed.ts";
import type { AssessmentData } from "../assessment.ts";
import type {
  AiSuggestion, AssessmentResponse, Dimension, DimensionSuggestion, MasterRequirement, Need, Priority, Project, ProjectRequirement,
  ProjectVendor, RfxResponse, Vendor, VendorStatus,
} from "../types.ts";

export interface Store {
  version: number;
  seq: number;
  needs: Need[];
  reqs: MasterRequirement[];
  projects: Project[];
  projectNeeds: [number, number][];
  responses: AssessmentResponse[];
  preqs: ProjectRequirement[];
  ai: Record<number, { created_at: string; summary: string; suggestions: AiSuggestion[] }>;
  vendors: Vendor[];
  dimensions: Dimension[];
  projectVendors: ProjectVendor[];
  rfx: RfxResponse[];
  dimAi: Record<number, { created_at: string; summary: string; suggestions: DimensionSuggestion[] }>;
}

export interface AiRequest {
  system: string;
  prompt: string;
  schema: object;
  /** Beskrivning av JSON-formatet för motorer utan schemastöd. */
  shape: string;
}

export interface ApiAdapter {
  load(): Store | null;
  save(store: Store): void;
  /** Returnerar modellens svar som JSON. Kastar Error med användarvänligt meddelande. */
  ai: ((req: AiRequest) => Promise<unknown>) | null;
  aiLabel?: string;
  /** Skapa demoprojektet när lagringen är tom (standard: ja). */
  demo?: boolean;
}

const STORE_VERSION = 3;
let adapter: ApiAdapter = { load: () => null, save: () => {}, ai: null };
const now = () => new Date().toISOString();
const PRIOS: Priority[] = ["must", "should", "nice"];
const prio = (v: unknown, d: Priority = "should"): Priority => (PRIOS.includes(v as Priority) ? (v as Priority) : d);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
type Row = Record<string, unknown>;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function parseTsv(tsv: string) {
  return tsv.trim().split("\n").map((l) => l.split("|").map((c) => c.trim()));
}

function emptyStore(): Store {
  return { version: STORE_VERSION, seq: 1, needs: [], reqs: [], projects: [], projectNeeds: [], responses: [], preqs: [], ai: {}, vendors: [], dimensions: [], projectVendors: [], rfx: [], dimAi: {} };
}

function seedVendors(s: Store) {
  for (const v of VENDOR_SEED) s.vendors.push({ id: s.seq++, ...v, indicativePrice: v.indicativePrice ?? null, updated_at: now(), updated_by: "Cavendi" });
}

function seed(): Store {
  const s: Store = emptyStore();
  const id = () => s.seq++;
  for (const [code, category, subcategory, title, description, p] of parseTsv(REQS_TSV)) s.reqs.push({ id: id(), code, category, subcategory, title, description, default_priority: prio(p) });
  const byCode = new Map(s.reqs.map((r) => [r.code, r.id]));
  for (const [code, category, subcategory, title, description, rc] of parseTsv(NEEDS_TSV))
    s.needs.push({ id: id(), code, category, subcategory, title, description, project_id: null, requirement_ids: (rc ?? "").split(",").map((c) => byCode.get(c.trim())).filter((x): x is number => !!x) });
  if (adapter.demo === false) {
    seedVendors(s);
    return s;
  }
  const pid = id();
  s.projects.push({ id: pid, ...DEMO_PROJECT, status: "Pågående", created_at: now(), updated_at: now(), updated_by: "Demo" });
  for (const c of DEMO_NEED_CODES) {
    const n = s.needs.find((x) => x.code === c);
    if (n) s.projectNeeds.push([pid, n.id]);
  }
  for (const r of demoResponses()) s.responses.push({ id: id(), project_id: pid, filename: r.filename, uploaded_at: now(), data: r.data });
  seedVendors(s);
  seedDemoStep3(s, pid);
  return s;
}

/** Demoprojektet: krav, bedömningsmodell, leverantörer och TESTDATA-svar för tre leverantörer. */
function seedDemoStep3(s: Store, pid: number) {
  const p = s.projects.find((x) => x.id === pid)!;
  p.volumes = { ...DEFAULT_VOLUMES };
  for (const d of STANDARD_DIMENSIONS) s.dimensions.push({ id: s.seq++, project_id: pid, ...d });
  const selected = s.projectNeeds.filter(([x]) => x === pid).map(([, n]) => n);
  for (const nid of selected) {
    const n = s.needs.find((x) => x.id === nid)!;
    for (const rid of n.requirement_ids ?? []) {
      let q = s.preqs.find((x) => x.project_id === pid && x.source_req_id === rid);
      if (!q) {
        const mr = s.reqs.find((x) => x.id === rid)!;
        q = { id: s.seq++, project_id: pid, source_req_id: rid, code: mr.code, category: mr.category, subcategory: mr.subcategory, title: mr.title, description: mr.description, priority: mr.default_priority, origin: "mapping", need_ids: [], dimension_ids: [] };
        s.preqs.push(q);
      }
      if (!q.need_ids.includes(nid)) q.need_ids.push(nid);
    }
  }
  const dims = s.dimensions.filter((d) => d.project_id === pid);
  for (const q of s.preqs.filter((x) => x.project_id === pid)) {
    const d = dims.find((x) => x.key === defaultDimensionFor(q.category, q.subcategory)) ?? dims[0];
    q.dimension_ids = [d.id];
  }
  for (const [name, status] of DEMO_VENDORS) {
    const v = s.vendors.find((x) => x.name === name);
    if (v) s.projectVendors.push({ project_id: pid, vendor_id: v.id, status, note: "", overrides: {} });
  }
  const reqs = s.preqs.filter((x) => x.project_id === pid);
  for (const v of s.vendors.filter((x) => x.indicativePrice?.testdata)) {
    if (!s.projectVendors.some((pv) => pv.project_id === pid && pv.vendor_id === v.id)) continue;
    const price: PriceSheet = JSON.parse(JSON.stringify(v.indicativePrice));
    // Offerten avviker något från den indikativa bilden
    for (const k of Object.keys(price.prices)) if (price.prices[k] != null) price.prices[k] = Math.round(price.prices[k]! * 0.92 * 100) / 100;
    s.rfx.push({
      id: s.seq++, project_id: pid, vendor_id: v.id, kind: "RFP", filename: `TESTDATA RFP-svar ${v.name}.xlsx`, uploaded_at: now(),
      answers: demoRfxAnswers(reqs, v.name), price, vendorInfo: { "Leverantör (företagsnamn)": v.name }, testdata: true,
    });
  }
}

let store: Store = emptyStore();

/** Kopplar in lagring och AI. Anropas en gång vid start. */
export function initApi(a: ApiAdapter) {
  adapter = a;
  store = migrate(a.load()) ?? seed();
  save();
}

function migrate(s: Store | null): Store | null {
  if (!s) return null;
  const e = emptyStore();
  const m = { ...e, ...s } as Store;
  if (!m.vendors.length) seedVendors(m);
  for (const p of m.projects) if (!p.volumes) p.volumes = { ...DEFAULT_VOLUMES };
  m.version = STORE_VERSION;
  return m;
}

let dirty = false;
function save() {
  dirty = true;
  adapter.save(store);
}

/**
 * Kör en förfrågan mot en given lagringsversion (serverlös drift: data läses från databasen per förfrågan).
 * Returnerar resultatet och, om något ändrats, den nya lagringen att skriva tillbaka.
 */
export async function handleScoped(data: Store | null, method: string, url: string, body: unknown, user: string) {
  const loaded = migrate(data);
  store = loaded ?? seed();
  dirty = !loaded;
  const result = await handle(method, url, body, user);
  return { result, changed: dirty, store };
}

/** Kopplar in AI och inställningar utan att läsa lagring (används med handleScoped). */
export function configureApi(a: Omit<ApiAdapter, "load" | "save">) {
  adapter = { ...a, load: () => null, save: () => {} };
}

export function resetStore() {
  store = seed();
  save();
}

const nextId = () => store.seq++;
function nextCode(list: { code: string }[], prefix: string) {
  const max = list.filter((x) => x.code.startsWith(prefix)).reduce((m, x) => Math.max(m, Number(x.code.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}
function project(id: number) {
  const p = store.projects.find((x) => x.id === id);
  if (!p) throw new HttpError(404, "Projektet finns inte.");
  return p;
}
function touch(p: Project, user: string) {
  p.updated_at = now();
  p.updated_by = user || null;
}
const selectedIds = (pid: number) => store.projectNeeds.filter(([p]) => p === pid).map(([, n]) => n);
const projectReqs = (pid: number) => store.preqs.filter((r) => r.project_id === pid).sort((a, b) => a.category.localeCompare(b.category, "sv") || a.subcategory.localeCompare(b.subcategory, "sv") || a.code.localeCompare(b.code));
const sortNeeds = (l: Need[]) => [...l].sort((a, b) => a.category.localeCompare(b.category, "sv") || a.subcategory.localeCompare(b.subcategory, "sv") || a.code.localeCompare(b.code));

function stats(pid: number) {
  const sel = selectedIds(pid);
  const reqs = projectReqs(pid);
  const covered = new Set(reqs.flatMap((r) => r.need_ids));
  return {
    needs: sel.length,
    responses: store.responses.filter((r) => r.project_id === pid).length,
    requirements: reqs.length,
    must: reqs.filter((r) => r.priority === "must").length,
    unmappedNeeds: sel.filter((n) => !covered.has(n)).length,
  };
}

export type ApiResult = { json: unknown } | { file: { filename: string; data: Uint8Array } };

function splitLine(line: string) {
  const sep = line.includes("\t") ? "\t" : line.includes("|") ? "|" : ";";
  return line.split(sep).map((c) => c.trim());
}

async function rowsFromUpload(body: unknown): Promise<string[][]> {
  if (body instanceof FormData) {
    const f = body.get("file") as File | null;
    if (!f) return [];
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await f.arrayBuffer());
    const rows: string[][] = [];
    wb.worksheets[0].eachRow((r) => rows.push((r.values as unknown[]).slice(1).map((v) => (v == null ? "" : typeof v === "object" ? String((v as { text?: string; result?: unknown }).text ?? (v as { result?: unknown }).result ?? "") : String(v)).trim())));
    return rows;
  }
  return str((body as Row).text).split(/\r?\n/).filter((l) => l.trim()).map(splitLine);
}

export async function handle(method: string, url: string, body: unknown, user: string): Promise<ApiResult> {
  const u = new URL(url, "http://x");
  const path = u.pathname;
  const b = (body ?? {}) as Row;
  const m = (re: RegExp) => path.match(re);
  let r: RegExpMatchArray | null;
  const ok = (json: unknown) => {
    save();
    return { json };
  };

  if (path === "/api/meta") return { json: { aiConfigured: !!adapter.ai, aiLabel: adapter.aiLabel ?? null } };

  // ---------------- Bibliotek
  if (path === "/api/needs" && method === "GET") return { json: sortNeeds(store.needs.filter((n) => n.project_id == null)) };
  if (path === "/api/needs" && method === "POST") {
    if (!str(b.title) || !str(b.category)) throw new HttpError(400, "Rubrik och kategori krävs.");
    const pid = b.project_id ? Number(b.project_id) : null;
    const code = str(b.code) || (pid ? nextCode(store.needs.filter((n) => n.project_id === pid), "EGEN-") : nextCode(store.needs, "B-"));
    const n: Need = { id: nextId(), code, category: str(b.category), subcategory: str(b.subcategory), title: str(b.title), description: str(b.description), project_id: pid, requirement_ids: Array.isArray(b.requirement_ids) ? (b.requirement_ids as number[]) : [] };
    store.needs.push(n);
    if (pid) {
      store.projectNeeds.push([pid, n.id]);
      touch(project(pid), user);
    }
    return ok(n);
  }
  if ((r = m(/^\/api\/needs\/(\d+)$/))) {
    const id = Number(r[1]);
    const n = store.needs.find((x) => x.id === id);
    if (!n) throw new HttpError(404, "Behovet finns inte.");
    if (method === "DELETE") {
      store.needs = store.needs.filter((x) => x.id !== id);
      store.projectNeeds = store.projectNeeds.filter(([, x]) => x !== id);
      store.preqs.forEach((q) => (q.need_ids = q.need_ids.filter((x) => x !== id)));
      return ok(undefined);
    }
    if (b.promote === true && n.project_id) {
      n.project_id = null;
      if (n.code.startsWith("EGEN-")) n.code = nextCode(store.needs, "B-");
    }
    for (const k of ["code", "category", "subcategory", "title", "description"] as const) if (b[k] !== undefined) (n[k] as string) = str(b[k]) || (k === "code" ? n.code : "");
    if (Array.isArray(b.requirement_ids)) n.requirement_ids = b.requirement_ids as number[];
    return ok(n);
  }
  if (path === "/api/requirements" && method === "GET") return { json: [...store.reqs].sort((a, c) => a.category.localeCompare(c.category, "sv") || a.subcategory.localeCompare(c.subcategory, "sv") || a.code.localeCompare(c.code)) };
  if (path === "/api/requirements" && method === "POST") {
    if (!str(b.title) || !str(b.category)) throw new HttpError(400, "Rubrik och kategori krävs.");
    const code = str(b.code) || nextCode(store.reqs, "K-");
    if (store.reqs.some((x) => x.code === code)) throw new HttpError(409, `Kravkod ${code} finns redan.`);
    const q: MasterRequirement = { id: nextId(), code, category: str(b.category), subcategory: str(b.subcategory), title: str(b.title), description: str(b.description), default_priority: prio(b.default_priority) };
    store.reqs.push(q);
    return ok(q);
  }
  if ((r = m(/^\/api\/requirements\/(\d+)$/))) {
    const id = Number(r[1]);
    const q = store.reqs.find((x) => x.id === id);
    if (!q) throw new HttpError(404, "Kravet finns inte.");
    if (method === "DELETE") {
      store.reqs = store.reqs.filter((x) => x.id !== id);
      store.needs.forEach((n) => (n.requirement_ids = (n.requirement_ids ?? []).filter((x) => x !== id)));
      store.preqs.forEach((p) => p.source_req_id === id && (p.source_req_id = null));
      return ok(undefined);
    }
    for (const k of ["category", "subcategory", "title", "description"] as const) if (b[k] !== undefined) q[k] = str(b[k]);
    if (b.default_priority) q.default_priority = prio(b.default_priority);
    return ok(q);
  }
  if ((r = m(/^\/api\/import\/(needs|requirements)$/))) {
    let rows = await rowsFromUpload(body);
    if (rows.length && /kategori|category|rubrik|titel|behov|krav/i.test(rows[0].join(" ")) && !/^[A-Z]+-\d+/.test(rows[0][0] ?? "")) rows = rows.slice(1);
    let created = 0, updated = 0;
    const skipped: string[] = [];
    for (const raw of rows) {
      const hasCode = /^[A-ZÅÄÖ]{1,6}-?\d+/i.test(raw[0] ?? "");
      const [code, category, subcategory = "", title, description = "", extra] = hasCode ? raw : ["", ...raw];
      if (!category || !title) {
        skipped.push(raw.join(" | ").slice(0, 80));
        continue;
      }
      if (r[1] === "needs") {
        let n = code ? store.needs.find((x) => x.code === code && x.project_id == null) : undefined;
        if (n) Object.assign(n, { category, subcategory, title, description }), updated++;
        else store.needs.push((n = { id: nextId(), code: code || nextCode(store.needs, "B-"), category, subcategory, title, description, project_id: null, requirement_ids: [] })), created++;
        for (const rc of (extra ?? "").split(/[,\s]+/).filter(Boolean)) {
          const q = store.reqs.find((x) => x.code === rc);
          if (q && !n.requirement_ids!.includes(q.id)) n.requirement_ids!.push(q.id);
        }
      } else {
        const p: Priority = extra ? (/must|ska/i.test(extra) ? "must" : /nice|önsk/i.test(extra) ? "nice" : "should") : "should";
        const q = code ? store.reqs.find((x) => x.code === code) : undefined;
        if (q) Object.assign(q, { category, subcategory, title, description, default_priority: p }), updated++;
        else store.reqs.push({ id: nextId(), code: code || nextCode(store.reqs, "K-"), category, subcategory, title, description, default_priority: p }), created++;
      }
    }
    return ok({ created, updated, skipped });
  }

  // ---------------- Leverantörsbibliotek (Cavendis POV)
  if (path === "/api/vendors" && method === "GET") return { json: [...store.vendors].sort((a, c) => a.name.localeCompare(c.name, "sv")) };
  if (path === "/api/vendors" && method === "POST") {
    if (!str(b.name)) throw new HttpError(400, "Namn krävs.");
    const v: Vendor = { id: nextId(), name: str(b.name), origin: "", country: "", owner: "", type: "", about: [], strengths: [], weaknesses: [], references: [], costLevel: "Medel", costNote: "", contact: [], partners: [], scores: {}, indicativePrice: null, updated_at: now(), updated_by: user || null };
    applyVendor(v, b);
    store.vendors.push(v);
    return ok(v);
  }
  if ((r = m(/^\/api\/vendors\/(\d+)$/))) {
    const id = Number(r[1]);
    const v = store.vendors.find((x) => x.id === id);
    if (!v) throw new HttpError(404, "Leverantören finns inte.");
    if (method === "DELETE") {
      store.vendors = store.vendors.filter((x) => x.id !== id);
      store.projectVendors = store.projectVendors.filter((x) => x.vendor_id !== id);
      store.rfx = store.rfx.filter((x) => x.vendor_id !== id);
      return ok(undefined);
    }
    applyVendor(v, b);
    v.updated_at = now();
    v.updated_by = user || null;
    return ok(v);
  }

  // ---------------- Projekt
  if (path === "/api/projects" && method === "GET") return { json: [...store.projects].sort((a, c) => c.updated_at.localeCompare(a.updated_at)).map((p) => ({ ...p, stats: stats(p.id) })) };
  if (path === "/api/projects" && method === "POST") {
    if (!str(b.name) || !str(b.customer)) throw new HttpError(400, "Projektnamn och kund krävs.");
    const p: Project = { id: nextId(), name: str(b.name), customer: str(b.customer), description: str(b.description), status: "Pågående", created_at: now(), updated_at: now(), updated_by: user || null, volumes: { ...DEFAULT_VOLUMES } };
    store.projects.push(p);
    for (const d of STANDARD_DIMENSIONS) store.dimensions.push({ id: nextId(), project_id: p.id, ...d });
    return ok(p);
  }
  if (!(r = m(/^\/api\/projects\/(\d+)(\/.*)?$/))) throw new HttpError(404, "Okänd adress.");
  const pid = Number(r[1]);
  const sub = r[2] ?? "";
  const p = project(pid);

  if (sub === "") {
    if (method === "GET") return { json: { ...p, stats: stats(pid) } };
    if (method === "PUT") {
      for (const k of ["name", "customer", "description", "status"] as const) if (b[k] !== undefined) p[k] = str(b[k]);
      touch(p, user);
      return ok(p);
    }
    if (method === "DELETE") {
      store.projects = store.projects.filter((x) => x.id !== pid);
      store.projectNeeds = store.projectNeeds.filter(([x]) => x !== pid);
      store.needs = store.needs.filter((n) => n.project_id !== pid);
      store.responses = store.responses.filter((x) => x.project_id !== pid);
      store.preqs = store.preqs.filter((x) => x.project_id !== pid);
      delete store.ai[pid];
      delete store.dimAi[pid];
      store.dimensions = store.dimensions.filter((x) => x.project_id !== pid);
      store.projectVendors = store.projectVendors.filter((x) => x.project_id !== pid);
      store.rfx = store.rfx.filter((x) => x.project_id !== pid);
      return ok(undefined);
    }
  }

  if (sub === "/needs") return { json: { selected: selectedIds(pid), custom: sortNeeds(store.needs.filter((n) => n.project_id === pid)) } };
  if (sub === "/needs/select") {
    const ids = (b.need_ids as number[]) ?? [];
    for (const nid of ids) {
      const has = store.projectNeeds.some(([x, n]) => x === pid && n === nid);
      if (b.selected && !has) store.projectNeeds.push([pid, nid]);
      if (!b.selected) {
        store.projectNeeds = store.projectNeeds.filter(([x, n]) => !(x === pid && n === nid));
        store.preqs.filter((q) => q.project_id === pid).forEach((q) => (q.need_ids = q.need_ids.filter((x) => x !== nid)));
      }
    }
    touch(p, user);
    return ok({ ok: true });
  }

  if (sub === "/assessment/template") return { file: { filename: `Självskattning nuläge - ${p.customer}.xlsx`, data: await buildAssessmentTemplate(p) } };
  if (sub === "/assessment" && method === "GET") return { json: store.responses.filter((x) => x.project_id === pid) };
  if (sub === "/assessment/upload") {
    const files = (body as FormData).getAll("files") as File[];
    if (!files.length) throw new HttpError(400, "Ingen fil bifogad.");
    const results = [];
    for (const f of files) {
      try {
        const { data, warnings, projectId } = await parseAssessment(await f.arrayBuffer());
        if (projectId && Number(projectId) !== pid) warnings.push("Filen skapades för ett annat projekt.");
        store.responses.push({ id: nextId(), project_id: pid, filename: f.name, uploaded_at: now(), data: data as AssessmentData });
        results.push({ filename: f.name, ok: true, warnings, respondent: data.respondent.name });
      } catch (e) {
        results.push({ filename: f.name, ok: false, warnings: [(e as Error).message] });
      }
    }
    touch(p, user);
    return ok(results);
  }
  if ((r = sub.match(/^\/assessment\/(\d+)$/)) && method === "DELETE") {
    store.responses = store.responses.filter((x) => x.id !== Number(r![1]));
    touch(p, user);
    return ok(undefined);
  }

  if (sub === "/requirements" && method === "GET") return { json: projectReqs(pid) };
  if (sub === "/requirements/generate") {
    let created = 0, linked = 0;
    for (const nid of selectedIds(pid)) {
      const n = store.needs.find((x) => x.id === nid);
      for (const rid of n?.requirement_ids ?? []) {
        let q = store.preqs.find((x) => x.project_id === pid && x.source_req_id === rid);
        if (!q) {
          const mr = store.reqs.find((x) => x.id === rid);
          if (!mr) continue;
          store.preqs.push((q = { id: nextId(), project_id: pid, source_req_id: rid, code: mr.code, category: mr.category, subcategory: mr.subcategory, title: mr.title, description: mr.description, priority: mr.default_priority, origin: "mapping", need_ids: [], dimension_ids: defaultDims(pid, mr.category, mr.subcategory) }));
          created++;
        }
        if (!q.need_ids.includes(nid)) q.need_ids.push(nid), linked++;
      }
    }
    touch(p, user);
    return ok({ created, linked });
  }
  if (sub === "/requirements/from-library") {
    let created = 0;
    for (const rid of (b.req_ids as number[]) ?? []) {
      if (store.preqs.some((x) => x.project_id === pid && x.source_req_id === rid)) continue;
      const mr = store.reqs.find((x) => x.id === rid);
      if (!mr) continue;
      store.preqs.push({ id: nextId(), project_id: pid, source_req_id: rid, code: mr.code, category: mr.category, subcategory: mr.subcategory, title: mr.title, description: mr.description, priority: mr.default_priority, origin: "manual", need_ids: [], dimension_ids: defaultDims(pid, mr.category, mr.subcategory) });
      created++;
    }
    touch(p, user);
    return ok({ created });
  }
  if (sub === "/requirements" && method === "POST") {
    if (!str(b.title) || !str(b.category)) throw new HttpError(400, "Rubrik och kategori krävs.");
    const q: ProjectRequirement = { id: nextId(), project_id: pid, source_req_id: null, code: nextCode(projectReqs(pid), "P-"), category: str(b.category), subcategory: str(b.subcategory), title: str(b.title), description: str(b.description), priority: prio(b.priority), origin: b.origin === "ai" ? "ai" : "manual", need_ids: Array.isArray(b.need_ids) ? (b.need_ids as number[]) : [], dimension_ids: Array.isArray(b.dimension_ids) ? (b.dimension_ids as number[]) : defaultDims(pid, str(b.category), str(b.subcategory)) };
    store.preqs.push(q);
    touch(p, user);
    return ok(q);
  }
  if (sub === "/requirements/bulk") {
    const ids = new Set((b.ids as number[]) ?? []);
    if (b.remove) store.preqs = store.preqs.filter((q) => !(q.project_id === pid && ids.has(q.id)));
    else if (b.priority) store.preqs.forEach((q) => q.project_id === pid && ids.has(q.id) && (q.priority = prio(b.priority)));
    touch(p, user);
    return ok({ ok: true });
  }
  if ((r = sub.match(/^\/requirements\/(\d+)$/))) {
    const id = Number(r[1]);
    const q = store.preqs.find((x) => x.id === id && x.project_id === pid);
    if (!q) throw new HttpError(404, "Kravet finns inte.");
    if (method === "DELETE") store.preqs = store.preqs.filter((x) => x.id !== id);
    else {
      for (const k of ["category", "subcategory", "title", "description"] as const) if (b[k] !== undefined) q[k] = str(b[k]);
      if (b.priority) q.priority = prio(b.priority);
      if (Array.isArray(b.need_ids)) q.need_ids = b.need_ids as number[];
      if (Array.isArray(b.dimension_ids)) q.dimension_ids = b.dimension_ids as number[];
    }
    touch(p, user);
    return ok(method === "DELETE" ? undefined : q);
  }

  if (sub === "/ai" && method === "GET") return { json: store.ai[pid] ?? null };
  if (sub === "/ai" && method === "POST") {
    const sel = new Set(selectedIds(pid));
    const input = {
      customer: p.customer,
      description: p.description,
      needs: store.needs.filter((n) => sel.has(n.id)),
      requirements: projectReqs(pid),
      responses: store.responses.filter((x) => x.project_id === pid).map((x) => x.data),
    };
    const parsed = (await callAi({
      system: SYSTEM,
      prompt: buildContext(input),
      schema: SCHEMA,
      shape: '{"summary": string, "suggestions": [{"kind": "add"|"change", "target_requirement_id": number|null, "title": string, "description": string, "category": string, "subcategory": string, "priority": "must"|"should"|"nice", "rationale": string, "need_ids": number[]}]}',
    })) as { summary: string; suggestions: Omit<AiSuggestion, "id" | "status">[] };
    if (!parsed || !Array.isArray(parsed.suggestions)) throw new HttpError(502, "AI-svaret saknade förslag. Försök igen.");
    parsed.suggestions = parsed.suggestions.map((x) => ({ ...x, need_ids: Array.isArray(x.need_ids) ? x.need_ids : [], priority: prio(x.priority) }));
    const out = { created_at: now(), ...normalizeSuggestions(parsed, input) } as Store["ai"][number];
    store.ai[pid] = out;
    return ok(out);
  }
  if ((r = sub.match(/^\/ai\/(?!dimensions|report)(.+)$/))) {
    const s = store.ai[pid]?.suggestions.find((x) => x.id === r![1]);
    if (!s) throw new HttpError(404, "Förslaget finns inte.");
    s.status = b.status as AiSuggestion["status"];
    return ok(s);
  }

  if (sub === "/rfx") {
    const kind = u.searchParams.get("kind") === "RFI" ? "RFI" : "RFP";
    const reqs = projectReqs(pid);
    if (!reqs.length) throw new HttpError(400, "Projektet har inga krav ännu.");
    return { file: { filename: `${kind} affärssystem - ${p.customer}.xlsx`, data: await buildRfx(kind, p, reqs, p.volumes ?? DEFAULT_VOLUMES) } };
  }

  // ---------------- Volymer
  if (sub === "/volumes" && method === "PUT") {
    const v = { ...(p.volumes ?? DEFAULT_VOLUMES) };
    for (const f of VOLUME_FIELDS) {
      const n = Number((b.volumes as Row | undefined)?.[f.key]);
      if (Number.isFinite(n) && n >= 0) v[f.key] = n;
    }
    p.volumes = v;
    touch(p, user);
    return ok(v);
  }

  // ---------------- Bedömningsmodell
  if (sub === "/dimensions" && method === "GET") return { json: projectDims(pid) };
  if (sub === "/dimensions" && method === "POST") {
    if (!str(b.name)) throw new HttpError(400, "Namn krävs.");
    const d: Dimension = { id: nextId(), project_id: pid, key: "", name: str(b.name), description: str(b.description), weight: Number(b.weight) || 10, kind: "functional" };
    store.dimensions.push(d);
    touch(p, user);
    return ok(d);
  }
  if (sub === "/dimensions/weights" && method === "POST") {
    const w = (b.weights ?? {}) as Record<string, number>;
    for (const d of projectDims(pid)) if (w[d.id] != null && Number.isFinite(Number(w[d.id]))) d.weight = Math.max(0, Number(w[d.id]));
    touch(p, user);
    return ok(projectDims(pid));
  }
  if (sub === "/dimensions/autolink" && method === "POST") {
    let linked = 0;
    for (const q of projectReqs(pid)) {
      if (!b.overwrite && (q.dimension_ids ?? []).length) continue;
      q.dimension_ids = defaultDims(pid, q.category, q.subcategory);
      linked++;
    }
    touch(p, user);
    return ok({ linked });
  }
  if ((r = sub.match(/^\/dimensions\/(\d+)$/))) {
    const d = store.dimensions.find((x) => x.id === Number(r![1]) && x.project_id === pid);
    if (!d) throw new HttpError(404, "Dimensionen finns inte.");
    if (method === "DELETE") {
      if (d.kind === "cost") throw new HttpError(400, "Kostnadsdimensionen kan inte tas bort. Sätt vikten till 0 i stället.");
      store.dimensions = store.dimensions.filter((x) => x.id !== d.id);
      for (const q of projectReqs(pid)) q.dimension_ids = (q.dimension_ids ?? []).filter((x) => x !== d.id);
      for (const pv of store.projectVendors.filter((x) => x.project_id === pid)) delete pv.overrides[d.id];
    } else {
      if (b.name !== undefined) d.name = str(b.name) || d.name;
      if (b.description !== undefined) d.description = str(b.description);
      if (b.weight !== undefined) d.weight = Math.max(0, Number(b.weight) || 0);
    }
    touch(p, user);
    return ok(method === "DELETE" ? undefined : d);
  }

  // AI-förslag för koppling krav -> dimension
  if (sub === "/ai/dimensions" && method === "GET") return { json: store.dimAi[pid] ?? null };
  if (sub === "/ai/dimensions" && method === "POST") {
    const dims = projectDims(pid);
    const reqs = projectReqs(pid);
    const parsed = (await callAi({
      system: DIM_SYSTEM,
      prompt: buildDimContext(p, dims, reqs),
      schema: DIM_SCHEMA,
      shape: '{"summary": string, "suggestions": [{"kind": "link"|"new_dimension", "requirement_id": number|null, "dimension_id": number|null, "name": string, "description": string, "rationale": string}]}',
    })) as { summary: string; suggestions: Omit<DimensionSuggestion, "id" | "status">[] };
    if (!parsed || !Array.isArray(parsed.suggestions)) throw new HttpError(502, "AI-svaret saknade förslag. Försök igen.");
    const reqIds = new Set(reqs.map((x) => x.id));
    const dimIds = new Set(dims.map((x) => x.id));
    const out = {
      created_at: now(),
      summary: String(parsed.summary ?? ""),
      suggestions: parsed.suggestions
        .filter((x) => (x.kind === "link" ? x.requirement_id != null && reqIds.has(x.requirement_id) && x.dimension_id != null && dimIds.has(x.dimension_id) : x.kind === "new_dimension" && !!x.name))
        .map((x) => ({ ...x, id: `d${nextId()}`, status: "open" as const })),
    };
    store.dimAi[pid] = out;
    return ok(out);
  }
  if ((r = sub.match(/^\/ai\/dimensions\/(.+)$/))) {
    const sg = store.dimAi[pid]?.suggestions.find((x) => x.id === r![1]);
    if (!sg) throw new HttpError(404, "Förslaget finns inte.");
    sg.status = b.status as DimensionSuggestion["status"];
    return ok(sg);
  }

  // ---------------- AI: skriftlig rekommendation (steg 4)
  if (sub === "/ai/report" && method === "POST") {
    const out = (await callAi({
      system: `Du är senior rådgivare på Cavendi och skriver ett utkast till rekommendation inför val av affärssystem.
Skriv på svenska, sakligt och konkret, utan överdrifter. Utgå bara från underlaget. Påpeka om underlaget är indikativt eller innehåller testdata.`,
      prompt: str(b.context).slice(0, 60000),
      schema: {
        type: "object", additionalProperties: false, required: ["summary", "recommendation", "risks", "next_steps"],
        properties: { summary: { type: "string" }, recommendation: { type: "string" }, risks: { type: "array", items: { type: "string" } }, next_steps: { type: "array", items: { type: "string" } } },
      },
      shape: '{"summary": string, "recommendation": string, "risks": string[], "next_steps": string[]}',
    })) as Row;
    return { json: { summary: String(out.summary ?? ""), recommendation: String(out.recommendation ?? ""), risks: (out.risks as string[]) ?? [], next_steps: (out.next_steps as string[]) ?? [] } };
  }

  // ---------------- Leverantörer i projektet
  if (sub === "/vendors" && method === "GET") return { json: store.projectVendors.filter((x) => x.project_id === pid) };
  if (sub === "/vendors" && method === "POST") {
    const vid = Number(b.vendor_id);
    if (!store.vendors.some((v) => v.id === vid)) throw new HttpError(404, "Leverantören finns inte.");
    let pv = store.projectVendors.find((x) => x.project_id === pid && x.vendor_id === vid);
    if (!pv) store.projectVendors.push((pv = { project_id: pid, vendor_id: vid, status: "long", note: "", overrides: {} }));
    if (b.status) pv.status = vendorStatus(b.status);
    touch(p, user);
    return ok(pv);
  }
  if ((r = sub.match(/^\/vendors\/(\d+)$/))) {
    const vid = Number(r[1]);
    const pv = store.projectVendors.find((x) => x.project_id === pid && x.vendor_id === vid);
    if (!pv) throw new HttpError(404, "Leverantören finns inte i projektet.");
    if (method === "DELETE") store.projectVendors = store.projectVendors.filter((x) => x !== pv);
    else {
      if (b.status) pv.status = vendorStatus(b.status);
      if (b.note !== undefined) pv.note = str(b.note);
      if (b.overrides && typeof b.overrides === "object") {
        for (const [k, val] of Object.entries(b.overrides as Record<string, unknown>)) {
          if (val == null || val === "") delete pv.overrides[Number(k)];
          else pv.overrides[Number(k)] = Math.max(0, Math.min(5, Number(val)));
        }
      }
    }
    touch(p, user);
    return ok(method === "DELETE" ? undefined : pv);
  }

  // ---------------- RFI/RFP-svar
  if (sub === "/rfx-responses" && method === "GET") return { json: store.rfx.filter((x) => x.project_id === pid) };
  if (sub === "/rfx-responses" && method === "POST") {
    const fd = body as FormData;
    const files = fd.getAll("files") as File[];
    const forced = Number(fd.get("vendor_id")) || null;
    if (!files.length) throw new HttpError(400, "Ingen fil bifogad.");
    const reqs = projectReqs(pid);
    const byCode = new Map(reqs.map((x) => [x.code, x.id]));
    const results = [];
    for (const f of files) {
      try {
        const parsed = await parseRfx(await f.arrayBuffer(), byCode);
        if (parsed.projectId && Number(parsed.projectId) !== pid) parsed.warnings.push("Filen skapades för ett annat projekt.");
        const vendorName = parsed.vendorInfo["Leverantör (företagsnamn)"] ?? "";
        const vendor = forced ? store.vendors.find((v) => v.id === forced) : matchVendor(vendorName, f.name, pid);
        if (!vendor) {
          results.push({ filename: f.name, ok: false, needsVendor: true, warnings: [`Kunde inte avgöra leverantör${vendorName ? ` för "${vendorName}"` : ""}. Välj leverantör och läs in igen.`] });
          continue;
        }
        const valid = new Set(reqs.map((x) => x.id));
        const answers = Object.fromEntries(Object.entries(parsed.answers).filter(([k]) => valid.has(Number(k))));
        store.rfx = store.rfx.filter((x) => !(x.project_id === pid && x.vendor_id === vendor.id && x.kind === parsed.kind));
        store.rfx.push({ id: nextId(), project_id: pid, vendor_id: vendor.id, kind: parsed.kind, filename: f.name, uploaded_at: now(), answers, price: parsed.price, vendorInfo: parsed.vendorInfo });
        if (!store.projectVendors.some((x) => x.project_id === pid && x.vendor_id === vendor.id)) store.projectVendors.push({ project_id: pid, vendor_id: vendor.id, status: "short", note: "", overrides: {} });
        results.push({ filename: f.name, ok: true, vendor: vendor.name, kind: parsed.kind, warnings: parsed.warnings });
      } catch (e) {
        results.push({ filename: f.name, ok: false, warnings: [(e as Error).message] });
      }
    }
    touch(p, user);
    return ok(results);
  }
  if ((r = sub.match(/^\/rfx-responses\/(\d+)$/))) {
    const resp = store.rfx.find((x) => x.id === Number(r![1]) && x.project_id === pid);
    if (!resp) throw new HttpError(404, "Svaret finns inte.");
    if (method === "DELETE") store.rfx = store.rfx.filter((x) => x !== resp);
    else if (b.vendor_id) resp.vendor_id = Number(b.vendor_id);
    touch(p, user);
    return ok(method === "DELETE" ? undefined : resp);
  }

  throw new HttpError(404, "Okänd adress.");
}

// ---------------------------------------------------------------- Hjälpfunktioner steg 3

const projectDims = (pid: number) => store.dimensions.filter((d) => d.project_id === pid);

function defaultDims(pid: number, category: string, subcategory: string): number[] {
  const dims = projectDims(pid);
  const key = defaultDimensionFor(category, subcategory);
  const d = dims.find((x) => x.key === key) ?? dims.find((x) => x.kind === "functional");
  return d ? [d.id] : [];
}

function vendorStatus(v: unknown): VendorStatus {
  return v === "short" || v === "out" ? v : "long";
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9åäö]+/g, " ").trim();

function matchVendor(name: string, filename: string, pid: number): Vendor | undefined {
  const inProject = new Set(store.projectVendors.filter((x) => x.project_id === pid).map((x) => x.vendor_id));
  const cands = [...store.vendors].sort((a, c) => Number(inProject.has(c.id)) - Number(inProject.has(a.id)) || c.name.length - a.name.length);
  for (const text of [name, filename]) {
    const t = norm(text);
    if (!t) continue;
    const hit = cands.find((v) => t.includes(norm(v.name)) || norm(v.name).includes(t)) ?? cands.find((v) => t.includes(norm(v.name).split(" ")[0]) && inProject.has(v.id));
    if (hit) return hit;
  }
  return undefined;
}

const LIST_FIELDS = ["about", "strengths", "weaknesses", "references", "contact", "partners"] as const;
function applyVendor(v: Vendor, b: Row) {
  for (const k of ["name", "origin", "country", "owner", "type", "costLevel", "costNote"] as const) if (b[k] !== undefined) v[k] = str(b[k]);
  for (const k of LIST_FIELDS) if (Array.isArray(b[k])) v[k] = (b[k] as unknown[]).map(String).map((x) => x.trim()).filter(Boolean);
  if (b.scores && typeof b.scores === "object") {
    for (const [k, val] of Object.entries(b.scores as Record<string, unknown>)) {
      if (val == null || val === "") delete v.scores[k];
      else v.scores[k] = Math.max(1, Math.min(5, Math.round(Number(val))));
    }
  }
  if (b.indicativePrice !== undefined) v.indicativePrice = b.indicativePrice as Vendor["indicativePrice"];
}

async function callAi(req: AiRequest): Promise<unknown> {
  if (!adapter.ai) throw new HttpError(503, "AI är inte aktiverat. Sätt ANTHROPIC_API_KEY på servern.");
  try {
    return await adapter.ai(req);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, (e as Error).message || "AI-anropet misslyckades. Försök igen.");
  }
}
