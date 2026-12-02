import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { api, confirmDialog } from "../api";
import { useProject } from "./ProjectLayout";
import { DropZone, Modal, Spec, fmtDate, groupBy, prioLabel, useToast, type SpecDef } from "../components/ui";
import { Dots, VendorEditor, VendorOnePager } from "../components/vendor";
import { VolumesEditor } from "../components/Volumes";
import { COST_DRIVERS, DEFAULT_SCENARIO, DEFAULT_VOLUMES, computeCost, fmtTkr, fmtSek, scenarioVolumes, type Scenario } from "../../shared/costModel";
import { latestResponse, scoreVendors, type Mode, type VendorResult } from "../../shared/scoring";
import type { Dimension, DimensionSuggestion, ProjectRequirement, RfxResponse, Vendor, VendorStatus } from "../../shared/types";

const STATUS_LABEL: Record<VendorStatus, string> = { long: "Longlist", short: "Shortlist", out: "Bortvald" };

export function useResults(mode: Mode, extra?: { scenario?: Partial<Scenario>; priceSensitivity?: number; weights?: Record<number, number> }) {
  const p = useProject();
  return useMemo(
    () =>
      scoreVendors({
        dims: p.dimensions,
        vendors: p.vendors,
        projectVendors: p.projectVendors,
        requirements: p.requirements,
        responses: p.rfx,
        volumes: p.project.volumes ?? DEFAULT_VOLUMES,
        mode,
        ...extra,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p, mode, JSON.stringify(extra)],
  );
}

export default function Step3() {
  const { tab = "oversikt" } = useParams();
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-3`;
  const hasFinal = p.rfx.length > 0;
  return (
    <>
      <div className="tabs">
        <NavLink to={base} end className={tab === "oversikt" ? "active" : ""}>Översikt</NavLink>
        <NavLink to={`${base}/modell`}>Modell</NavLink>
        <NavLink to={`${base}/leverantorer`}>Leverantörer</NavLink>
        <NavLink to={`${base}/indikativ`}>Indikativ</NavLink>
        <NavLink to={`${base}/prisbild`}>Prisbild</NavLink>
        <NavLink to={`${base}/svar`}>Svar RFI/RFP</NavLink>
        <NavLink to={`${base}/slutlig`}>Slutlig</NavLink>
        <NavLink to={`${base}/checklista`}>Checklista</NavLink>
        <span className="spacer" />
        <div className="tab-actions">
          <Link className="btn small" to={`/projekt/${p.project.id}/presentation/indikativ`}>Presentera indikativ</Link>
          {hasFinal && <Link className="btn small primary" to={`/projekt/${p.project.id}/presentation/slutlig`}>Presentera slutlig</Link>}
        </div>
      </div>
      {tab === "oversikt" && <Overview />}
      {tab === "modell" && <Model />}
      {tab === "leverantorer" && <Vendors />}
      {tab === "indikativ" && <Assessment mode="indicative" />}
      {tab === "prisbild" && <Prices />}
      {tab === "svar" && <Responses />}
      {tab === "slutlig" && <Assessment mode="final" />}
      {tab === "checklista" && <Step3Spec />}
    </>
  );
}

// ------------------------------------------------------------ Översikt
function Overview() {
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-3`;
  const ind = useResults("indicative");
  const fin = useResults("final");
  const weightSum = p.dimensions.reduce((a, d) => a + d.weight, 0);
  const unlinked = p.requirements.filter((r) => !(r.dimension_ids ?? []).length).length;
  const responded = new Set(p.rfx.map((r) => r.vendor_id));
  return (
    <div className="grid-3">
      <Link to={`${base}/modell`} className="card link">
        <div className="between"><h3>Bedömningsmodell</h3><span className="small muted">→</span></div>
        <div className="stack small" style={{ marginTop: 16 }}>
          {p.dimensions.map((d) => <div key={d.id} className="between"><span>{d.name}</span><span className="mono muted">{d.weight} %</span></div>)}
        </div>
        <p className="small" style={{ marginTop: 16 }}>
          {weightSum !== 100 && <span className="tag warn">Vikterna summerar till {weightSum} %</span>} {unlinked > 0 && <span className="tag warn">{unlinked} krav utan dimension</span>}
          {weightSum === 100 && !unlinked && <span className="muted">Alla krav är kopplade och vikterna summerar till 100 %.</span>}
        </p>
      </Link>
      <Link to={`${base}/indikativ`} className="card link">
        <div className="between"><h3>Indikativ bedömning</h3><span className="small muted">→</span></div>
        <p className="small muted">Cavendis POV och tidigare prisbilder.</p>
        <Top results={ind} />
      </Link>
      <Link to={`${base}/${p.rfx.length ? "slutlig" : "svar"}`} className="card link dark">
        <div className="between"><h3>Slutlig bedömning</h3><span className="small">→</span></div>
        <p className="small" style={{ color: "var(--sea)" }}>{responded.size} av {p.projectVendors.filter((x) => x.status !== "out").length} leverantörer har svarat på RFI/RFP.</p>
        {p.rfx.length ? <Top results={fin.filter((r) => r.response)} dark /> : <p>Läs in leverantörernas svar för att få en slutlig bedömning.</p>}
      </Link>
    </div>
  );
}

function Top({ results, dark }: { results: VendorResult[]; dark?: boolean }) {
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      {results.slice(0, 5).map((r, i) => (
        <div key={r.vendor.id} className="between">
          <span>{i + 1}. {r.vendor.name}</span>
          <span className="display" style={{ fontSize: 22, color: dark ? "#fff" : "var(--petrol)" }}>{r.total.toFixed(0)}</span>
        </div>
      ))}
      {!results.length && <p className="small muted">Välj leverantörer först.</p>}
    </div>
  );
}

// ------------------------------------------------------------ Bedömningsmodell
function Model() {
  const p = useProject();
  const toast = useToast();
  const [weights, setWeights] = useState<Record<number, number>>(() => Object.fromEntries(p.dimensions.map((d) => [d.id, d.weight])));
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState<Dimension | null>(null);
  useEffect(() => setWeights(Object.fromEntries(p.dimensions.map((d) => [d.id, d.weight]))), [p.dimensions]);
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  const dirty = p.dimensions.some((d) => weights[d.id] !== d.weight);
  const byDim = (d: Dimension) => p.requirements.filter((r) => (r.dimension_ids ?? []).includes(d.id));
  const unlinked = p.requirements.filter((r) => !(r.dimension_ids ?? []).length);

  async function saveWeights() {
    await api.post(`/api/projects/${p.project.id}/dimensions/weights`, { weights }).catch((e) => toast(e.message, "error"));
    p.reload();
  }
  async function autolink(overwrite: boolean) {
    if (overwrite && !(await confirmDialog("Ersätta alla kopplingar med standardkopplingen utifrån kravens kategori?", "Ersätt"))) return;
    const r = await api.post<{ linked: number }>(`/api/projects/${p.project.id}/dimensions/autolink`, { overwrite });
    toast(`${r.linked} krav kopplade`);
    p.reload();
  }

  return (
    <>
      <div className="split section">
        <div>
          <h2>Bedömningsmodell</h2>
          <p className="muted" style={{ marginTop: 12 }}>Dimensionerna leverantörerna bedöms på. Kraven kopplas till dimensionerna, så att RFI/RFP-svaren ger poäng i rätt dimension. Kostnad räknas fram ur prisbilden.</p>
        </div>
        <div>
          {p.dimensions.map((d) => (
            <div key={d.id} className="weight-row">
              <div>
                <div className="title-cell">{d.name} {d.kind === "cost" && <span className="tag">Prisbild</span>}</div>
                <div className="desc small">{d.description} {d.kind !== "cost" && <span className="faint">· {byDim(d).length} krav</span>}</div>
              </div>
              <input type="range" min={0} max={50} step={5} value={weights[d.id] ?? 0} onChange={(e) => setWeights({ ...weights, [d.id]: Number(e.target.value) })} aria-label={`Vikt ${d.name}`} />
              <span className="mono" style={{ textAlign: "right" }}>{weights[d.id]} %</span>
            </div>
          ))}
          <div className="between" style={{ marginTop: 16 }}>
            <span className={sum === 100 ? "small muted" : "tag warn"}>Summa {sum} %{sum !== 100 ? ". Bör vara 100 %, poängen normaliseras ändå." : ""}</span>
            <div className="btn-row">
              <button className="btn small" onClick={() => setAdding(true)}>Ny dimension</button>
              <button className="btn small primary" onClick={saveWeights} disabled={!dirty}>Spara vikter</button>
            </div>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <div>
            <h3>Krav per dimension</h3>
            <p className="small muted" style={{ margin: "6px 0 0" }}>Ett krav kan räknas in i flera dimensioner. I den slutliga bedömningen ger leverantörens svar på kraven dimensionens poäng, viktat med kravets prioritet (Must 3, Should 2, Nice 1).</p>
          </div>
          <div className="btn-row">
            {unlinked.length > 0 && <button className="btn small sea" onClick={() => autolink(false)}>Koppla {unlinked.length} okopplade</button>}
            <button className="btn small" onClick={() => autolink(true)}>Återställ standardkoppling</button>
          </div>
        </div>
        <table className="list">
          <tbody>
            {p.dimensions.filter((d) => d.kind !== "cost").map((d) => (
              <tr key={d.id}>
                <td style={{ width: "26%" }}>
                  <div className="title-cell">{d.name}</div>
                  <div className="small muted">{byDim(d).length} krav · {byDim(d).filter((r) => r.priority === "must").length} must</div>
                </td>
                <td>
                  <div className="chips">
                    {byDim(d).map((r) => <span key={r.id} className="chip" style={{ cursor: "default" }} title={r.description}><span className="count">{r.code}</span> {r.title}</span>)}
                    {!byDim(d).length && <span className="faint small">Inga krav. Dimensionen bedöms med Cavendis POV även i slutlig bedömning.</span>}
                  </div>
                </td>
                <td style={{ width: 150, textAlign: "right" }}>
                  <button className="btn ghost small" onClick={() => setLinking(d)}>Koppla krav</button>
                  {!d.key && (
                    <button className="btn danger small" onClick={async () => { if (!(await confirmDialog(`Ta bort dimensionen ${d.name}?`))) return; await api.del(`/api/projects/${p.project.id}/dimensions/${d.id}`); p.reload(); }}>Ta bort</button>
                  )}
                </td>
              </tr>
            ))}
            {unlinked.length > 0 && (
              <tr>
                <td><span className="tag warn">Ej kopplade</span></td>
                <td colSpan={2}><div className="chips">{unlinked.map((r) => <span key={r.id} className="chip" style={{ cursor: "default" }}><span className="count">{r.code}</span> {r.title}</span>)}</div></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <DimensionAi />
      {adding && <NewDimension onClose={() => setAdding(false)} />}
      {linking && <LinkReqs dim={linking} onClose={() => setLinking(null)} />}
    </>
  );
}

function NewDimension({ onClose, preset, onCreated }: { onClose: () => void; preset?: { name: string; description: string }; onCreated?: () => void }) {
  const p = useProject();
  const toast = useToast();
  const [f, setF] = useState({ name: preset?.name ?? "", description: preset?.description ?? "", weight: 10 });
  return (
    <Modal title="Ny dimension" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api.post(`/api/projects/${p.project.id}/dimensions`, f);
          onCreated?.();
          await p.reload();
          onClose();
        } catch (err) {
          toast((err as Error).message, "error");
        }
      }}>
        <label className="field"><span>Namn</span><input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span>Beskrivning</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="field"><span>Vikt (%)</span><input type="number" min={0} max={100} value={f.weight} onChange={(e) => setF({ ...f, weight: Number(e.target.value) })} /></label>
        <p className="small muted">Egna dimensioner saknar POV-poäng. Indikativt bedöms de genom att du sätter poäng per leverantör, slutligt via kopplade krav.</p>
        <div className="actions"><button type="button" className="btn ghost" onClick={onClose}>Avbryt</button><button className="btn primary">Skapa</button></div>
      </form>
    </Modal>
  );
}

function LinkReqs({ dim, onClose }: { dim: Dimension; onClose: () => void }) {
  const p = useProject();
  const toast = useToast();
  const [sel, setSel] = useState(new Set(p.requirements.filter((r) => (r.dimension_ids ?? []).includes(dim.id)).map((r) => r.id)));
  const [q, setQ] = useState("");
  const list = p.requirements.filter((r) => !q || `${r.code} ${r.title} ${r.category} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase()));
  const dimName = new Map(p.dimensions.map((d) => [d.id, d.name]));
  async function save() {
    try {
      for (const r of p.requirements) {
        const has = (r.dimension_ids ?? []).includes(dim.id);
        if (has !== sel.has(r.id)) await api.put(`/api/projects/${p.project.id}/requirements/${r.id}`, { dimension_ids: sel.has(r.id) ? [...(r.dimension_ids ?? []), dim.id] : (r.dimension_ids ?? []).filter((x) => x !== dim.id) });
      }
      await p.reload();
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }
  return (
    <Modal title={`Koppla krav: ${dim.name}`} onClose={onClose} wide>
      <input className="search" placeholder="Sök krav" value={q} onChange={(e) => setQ(e.target.value)} autoFocus style={{ marginBottom: 16 }} />
      <div style={{ maxHeight: "52vh", overflow: "auto" }}>
        <table className="list"><tbody>
          {list.map((r) => (
            <tr key={r.id} className={`clickable ${sel.has(r.id) ? "selected" : ""}`} onClick={() => { const s = new Set(sel); s.has(r.id) ? s.delete(r.id) : s.add(r.id); setSel(s); }}>
              <td style={{ width: 30 }}><input type="checkbox" readOnly checked={sel.has(r.id)} /></td>
              <td className="code" style={{ width: 60 }}>{r.code}</td>
              <td><div className="title-cell">{r.title}</div><div className="desc">{r.category} › {r.subcategory} · {prioLabel(r.priority)}</div></td>
              <td className="small muted" style={{ width: 220 }}>{(r.dimension_ids ?? []).filter((x) => x !== dim.id).map((x) => dimName.get(x)).join(", ")}</td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <div className="actions"><button className="btn ghost" onClick={onClose}>Avbryt</button><button className="btn primary" onClick={save}>Spara koppling</button></div>
    </Modal>
  );
}

interface DimAiState { created_at: string; summary: string; suggestions: DimensionSuggestion[] }

function DimensionAi() {
  const p = useProject();
  const toast = useToast();
  const [state, setState] = useState<DimAiState | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState<DimensionSuggestion | null>(null);
  const reqById = new Map(p.requirements.map((r) => [r.id, r]));
  const dimById = new Map(p.dimensions.map((d) => [d.id, d]));
  useEffect(() => {
    api.get<DimAiState | null>(`/api/projects/${p.project.id}/ai/dimensions`).then(setState);
  }, [p.project.id]);
  async function mark(s: DimensionSuggestion, status: DimensionSuggestion["status"]) {
    await api.put(`/api/projects/${p.project.id}/ai/dimensions/${s.id}`, { status });
    setState((st) => st && { ...st, suggestions: st.suggestions.map((x) => (x.id === s.id ? { ...x, status } : x)) });
  }
  async function accept(s: DimensionSuggestion) {
    if (s.kind === "new_dimension") return setCreating(s);
    const r = reqById.get(s.requirement_id!);
    if (!r) return;
    await api.put(`/api/projects/${p.project.id}/requirements/${r.id}`, { dimension_ids: [...new Set([...(r.dimension_ids ?? []), s.dimension_id!])] });
    await mark(s, "accepted");
    p.reload();
  }
  const open = state?.suggestions.filter((s) => (s.status ?? "open") === "open") ?? [];
  return (
    <div className="section">
      <div className="section-head">
        <div>
          <h3>AI-förslag</h3>
          <p className="small muted" style={{ margin: "6px 0 0" }}>AI granskar om kraven återspeglas rätt i modellen och föreslår kopplingar eller nya dimensioner. Inget ändras förrän du godkänner.</p>
        </div>
        {p.aiConfigured ? (
          <button className="btn primary small" disabled={loading || !p.requirements.length} onClick={async () => {
            setLoading(true);
            try { setState(await api.post<DimAiState>(`/api/projects/${p.project.id}/ai/dimensions`)); } catch (e) { toast((e as Error).message, "error"); } finally { setLoading(false); }
          }}>{loading ? "Analyserar…" : state ? "Analysera igen" : "Hämta förslag"}</button>
        ) : <span className="small muted">AI är inte aktiverat på servern.</span>}
      </div>
      {state && <div className="notice" style={{ marginBottom: 16 }}>{state.summary}</div>}
      <div className="stack">
        {open.map((s) => (
          <div key={s.id} className="card" style={{ padding: 20 }}>
            <div className="between" style={{ alignItems: "flex-start" }}>
              <div>
                <span className="tag ai">{s.kind === "link" ? "Koppling" : "Ny dimension"}</span>
                <div className="title-cell" style={{ marginTop: 6 }}>
                  {s.kind === "link" ? `${reqById.get(s.requirement_id!)?.code} ${reqById.get(s.requirement_id!)?.title} → ${dimById.get(s.dimension_id!)?.name}` : s.name}
                </div>
                {s.kind === "new_dimension" && <div className="desc">{s.description}</div>}
                <div className="desc" style={{ marginTop: 6 }}><strong>Motivering:</strong> {s.rationale}</div>
              </div>
              <div className="btn-row" style={{ marginLeft: 24 }}>
                <button className="btn ghost small" onClick={() => mark(s, "dismissed")}>Avfärda</button>
                <button className="btn primary small" onClick={() => accept(s)}>{s.kind === "link" ? "Koppla" : "Skapa"}</button>
              </div>
            </div>
          </div>
        ))}
        {state && !open.length && <p className="small muted">Inga öppna förslag.</p>}
      </div>
      {creating && <NewDimension preset={{ name: creating.name, description: creating.description }} onClose={() => setCreating(null)} onCreated={() => mark(creating, "accepted")} />}
    </div>
  );
}

// ------------------------------------------------------------ Leverantörer
const STATUS_OPTIONS: [VendorStatus | "none", string][] = [["none", "Ej med"], ["long", "Longlist"], ["short", "Shortlist"], ["out", "Bortvald"]];

function useVendorStatus() {
  const p = useProject();
  const pvBy = new Map(p.projectVendors.map((x) => [x.vendor_id, x]));
  async function setStatus(v: Vendor, status: VendorStatus | "none") {
    if (status === "none") await api.del(`/api/projects/${p.project.id}/vendors/${v.id}`);
    else await api.post(`/api/projects/${p.project.id}/vendors`, { vendor_id: v.id, status });
    await p.reload();
  }
  return { pvBy, setStatus };
}

function StatusSelect({ v }: { v: Vendor }) {
  const { pvBy, setStatus } = useVendorStatus();
  return (
    <select style={{ width: 120, padding: "4px 6px", fontSize: 13 }} value={pvBy.get(v.id)?.status ?? "none"} onChange={(e) => setStatus(v, e.target.value as VendorStatus | "none")} aria-label={`Status för ${v.name}`}>
      {STATUS_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
    </select>
  );
}

const povDims = (dims: Dimension[]) => dims.filter((d) => d.key && d.kind === "functional");
const povTotal = (v: Vendor, dims: Dimension[]) => povDims(dims).reduce((a, d) => a + (v.scores[d.key] ?? 0), 0);

function Vendors() {
  const p = useProject();
  const { pvBy } = useVendorStatus();
  const [show, setShow] = useState<Vendor | null>(null);
  const [edit, setEdit] = useState<Vendor | "new" | null>(null);
  const [assess, setAssess] = useState(false);
  const [filter, setFilter] = useState<"alla" | "valda">("valda");
  const counts = (s: VendorStatus) => p.projectVendors.filter((x) => x.status === s).length;
  const list = [...p.vendors].filter((v) => filter === "alla" || pvBy.has(v.id)).sort((a, b) => povTotal(b, p.dimensions) - povTotal(a, p.dimensions));
  return (
    <>
      <div className="split section">
        <div>
          <h2>Leverantörer</h2>
          <p className="muted" style={{ marginTop: 12 }}>Välj vilka leverantörer som ingår i {p.project.customer}s upphandling. Bedömningen är Cavendis point of view och gäller alla projekt.</p>
        </div>
        <div className="stack">
          <div className="grid-3" style={{ gap: 16 }}>
            <div className="stat"><div className="num">{counts("short")}</div><div className="lbl">på shortlist</div></div>
            <div className="stat"><div className="num">{counts("long")}</div><div className="lbl">på longlist</div></div>
            <div className="stat"><div className="num">{counts("out")}</div><div className="lbl">bortvalda</div></div>
          </div>
          <div className="btn-row">
            <button className="btn primary" onClick={() => setAssess(true)}>Alla leverantörer och bedömning</button>
            <button className="btn" onClick={() => setEdit("new")}>Ny leverantör</button>
          </div>
        </div>
      </div>

      <div className="between" style={{ marginBottom: 12 }}>
        <div className="seg">
          <button className={filter === "valda" ? "on" : ""} onClick={() => setFilter("valda")}>I projektet ({p.projectVendors.length})</button>
          <button className={filter === "alla" ? "on" : ""} onClick={() => setFilter("alla")}>Alla ({p.vendors.length})</button>
        </div>
      </div>
      <table className="list">
        <thead>
          <tr><th>Leverantör</th><th>Ursprung</th><th style={{ textAlign: "right" }}>POV-summa</th><th>Kostnad (indikativ)</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {list.map((v) => (
            <tr key={v.id} style={{ opacity: pvBy.get(v.id)?.status === "out" ? 0.55 : 1 }}>
              <td><div className="title-cell">{v.name}</div><div className="small muted">{v.type}</div></td>
              <td className="small">{v.origin}</td>
              <td className="mono" style={{ textAlign: "right" }}>{povTotal(v, p.dimensions)} av {povDims(p.dimensions).length * 5}</td>
              <td className="small">{v.costLevel}{v.indicativePrice?.testdata && <span className="tag warn" style={{ marginLeft: 6 }}>Testpris</span>}</td>
              <td><StatusSelect v={v} /></td>
              <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setShow(v)}>Onepager</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <div className="empty">Inga leverantörer i projektet ännu. Öppna <strong>Alla leverantörer och bedömning</strong> för att välja.</div>}

      {assess && <VendorAssessmentModal onClose={() => setAssess(false)} onOpen={(v) => setShow(v)} />}
      {show && <VendorOnePager vendor={show} onClose={() => setShow(null)} onEdit={() => { setEdit(show); setShow(null); }} />}
      {edit && <VendorEditor vendor={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => p.reload()} />}
    </>
  );
}

/** Interaktiv översikt: alla leverantörer, Cavendis bedömning per dimension (redigerbar) och status i projektet. */
function VendorAssessmentModal({ onClose, onOpen }: { onClose: () => void; onOpen: (v: Vendor) => void }) {
  const p = useProject();
  const toast = useToast();
  const { pvBy } = useVendorStatus();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"alla" | "valda">("alla");
  const dims = povDims(p.dimensions);
  const list = [...p.vendors]
    .filter((v) => (only === "alla" || pvBy.has(v.id)) && (!q || `${v.name} ${v.country} ${v.type}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => povTotal(b, p.dimensions) - povTotal(a, p.dimensions));

  async function setScore(v: Vendor, key: string, value: number | null) {
    try {
      await api.put(`/api/vendors/${v.id}`, { scores: { [key]: value } });
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <Modal title="Leverantörer och bedömning" onClose={onClose} xl>
      <p className="small muted" style={{ marginTop: -12 }}>
        Cavendis point of view, 1-5 per dimension. Klicka på en prick för att ändra. Ändringen sparas direkt i leverantörsbiblioteket och gäller alla projekt.
      </p>
      <div className="row" style={{ margin: "12px 0 16px", flexWrap: "wrap" }}>
        <input className="search" placeholder="Sök leverantör" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <div className="seg">
          <button className={only === "alla" ? "on" : ""} onClick={() => setOnly("alla")}>Alla</button>
          <button className={only === "valda" ? "on" : ""} onClick={() => setOnly("valda")}>I projektet</button>
        </div>
      </div>
      <div style={{ maxHeight: "62vh", overflow: "auto" }}>
        <table className="list matrix small">
          <thead>
            <tr>
              <th>Leverantör</th>
              {dims.map((d) => <th key={d.id} className="dim">{d.name}</th>)}
              <th style={{ textAlign: "right" }}>Summa</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((v) => (
              <tr key={v.id} style={{ opacity: pvBy.get(v.id)?.status === "out" ? 0.55 : 1 }}>
                <td>
                  <button className="btn ghost small" style={{ fontFamily: "var(--body)", textTransform: "none", fontSize: 14, padding: 0, color: "var(--ink)", fontWeight: 600 }} onClick={() => onOpen(v)}>{v.name}</button>
                  <div className="faint">{v.origin} · {v.costLevel}</div>
                </td>
                {dims.map((d) => <td key={d.id}><Dots value={v.scores[d.key] ?? null} onSet={(x) => setScore(v, d.key, x)} /></td>)}
                <td className="total-cell" style={{ fontSize: 20 }}>{povTotal(v, p.dimensions)}</td>
                <td><StatusSelect v={v} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions"><button className="btn primary" onClick={onClose}>Klar</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------ Bedömningsmatris (indikativ / slutlig)
function Assessment({ mode }: { mode: Mode }) {
  const p = useProject();
  const results = useResults(mode);
  const indicative = useResults("indicative");
  const [show, setShow] = useState<Vendor | null>(null);
  const [detail, setDetail] = useState<VendorResult | null>(null);
  const indTotal = new Map(indicative.map((r) => [r.vendor.id, r.total]));
  const shown = mode === "final" ? results.filter((r) => r.response) : results;
  const missing = mode === "final" ? results.filter((r) => !r.response) : [];
  const weightSum = p.dimensions.reduce((a, d) => a + d.weight, 0) || 1;


  if (!p.projectVendors.length)
    return <div className="empty card tint"><h3>Inga leverantörer valda</h3><p>Välj leverantörer under fliken Leverantörer.</p></div>;
  if (mode === "final" && !shown.length)
    return <div className="empty card tint"><h3>Inga svar inlästa</h3><p>Läs in leverantörernas RFI/RFP-svar under fliken RFI/RFP-svar.</p></div>;

  return (
    <>
      <div className="split section">
        <div>
          <h2>{mode === "indicative" ? "Indikativ bedömning" : "Slutlig bedömning"}</h2>
        </div>
        <p className="muted">
          {mode === "indicative"
            ? "Preliminär passform enligt Cavendis point of view per dimension, och kostnad från tidigare prisbilder. Bedömningen ändras under Leverantörer, via Alla leverantörer och bedömning."
            : "Poäng per dimension räknas från leverantörens svar på kopplade krav, viktat med kravens prioritet. Kostnad räknas från offererad prisbild. Dimensioner utan kopplade krav behåller indikativ poäng."}
        </p>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="list matrix">
          <thead>
            <tr>
              <th>Leverantör</th>
              {p.dimensions.map((d) => <th key={d.id} className="dim">{d.name}<span className="weight">{Math.round((100 * d.weight) / weightSum)} %</span></th>)}
              <th style={{ textAlign: "right" }}>Kostnad {DEFAULT_SCENARIO.years} år</th>
              <th style={{ textAlign: "right" }}>Summa</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.vendor.id}>
                <td>
                  <button className="btn ghost small" style={{ fontFamily: "var(--body)", textTransform: "none", fontSize: 15, padding: 0, color: "var(--ink)", fontWeight: 600 }} onClick={() => setShow(r.vendor)}>{r.vendor.name}</button>
                  <div className="small muted">{STATUS_LABEL[r.pv.status]} · {r.vendor.origin}{r.response?.testdata ? " · " : ""}{r.response?.testdata && <span className="tag warn">Testdata</span>}</div>
                  {r.mustFails.length > 0 && <div className="small" style={{ color: "#a3362b" }}>{r.mustFails.length} must-krav ej uppfyllda</div>}
                </td>
                {p.dimensions.map((d) => {
                  const ds = r.dims[d.id];
                  return (
                    <td key={d.id} title={ds?.detail ?? ds?.source}>
                      <Dots value={ds?.score ?? null} showNumber={mode === "final" || d.kind === "cost"} />
                    </td>
                  );
                })}
                <td className="mono small" style={{ textAlign: "right" }}>
                  {r.cost ? fmtTkr(r.cost.total) : <span className="muted">{r.vendor.costLevel}</span>}
                  {r.cost && <div className="faint">{r.costSource === "offert" ? "offert" : "indikativ"}</div>}
                </td>
                <td>
                  <div className="total-cell">{r.total.toFixed(0)}</div>
                  {mode === "final" && indTotal.has(r.vendor.id) && <Delta v={r.total - indTotal.get(r.vendor.id)!} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small faint" style={{ marginTop: 12 }}>Summa 0-100 = viktat snitt av dimensionernas poäng. Kostnadspoäng: billigaste leverantör får 5, övriga i proportion. Utan prisbild används indikativ kostnadsnivå.</p>
      {mode === "final" && (
        <div className="section" style={{ marginTop: 40 }}>
          <h3 style={{ marginBottom: 12 }}>Kravtäckning</h3>
          <table className="list">
            <thead><tr><th>Leverantör</th><th>Must have</th><th>Should have</th><th>Nice to have</th><th /></tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.vendor.id}>
                  <td className="title-cell">{r.vendor.name}</td>
                  {(["must", "should", "nice"] as const).map((k) => (
                    <td key={k} className="small mono">{r.coverage[k].total ? `${Math.round((100 * r.coverage[k].met) / r.coverage[k].total)} % uppfyllda${r.coverage[k].partial ? ` · ${r.coverage[k].partial} delvis` : ""}` : "-"}</td>
                  ))}
                  <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setDetail(r)}>Svar per krav</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {missing.length > 0 && <p className="small muted" style={{ marginTop: 12 }}>Har inte svarat: {missing.map((r) => r.vendor.name).join(", ")}.</p>}
        </div>
      )}
      {show && <VendorOnePager vendor={show} onClose={() => setShow(null)} />}
      {detail && detail.response && <AnswersModal response={detail.response} vendor={detail.vendor} onClose={() => setDetail(null)} />}
    </>
  );
}

function Delta({ v }: { v: number }) {
  if (Math.abs(v) < 0.5) return <div className="delta" style={{ textAlign: "right", color: "var(--faint)" }}>som indikativ</div>;
  return <div className={`delta ${v > 0 ? "up" : "down"}`} style={{ textAlign: "right" }}>{v > 0 ? "+" : ""}{v.toFixed(0)} mot indikativ</div>;
}

function AnswersModal({ response, vendor, onClose }: { response: RfxResponse; vendor: Vendor; onClose: () => void }) {
  const p = useProject();
  const [only, setOnly] = useState("");
  const rows = p.requirements.filter((r) => !only || (response.answers[r.id]?.answer || "Obesvarat") === only);
  const counts = groupBy(p.requirements, (r) => response.answers[r.id]?.answer || "Obesvarat");
  return (
    <Modal title={`${vendor.name}: svar per krav`} onClose={onClose} wide>
      <p className="small muted">{response.kind} · {response.filename} · inläst {fmtDate(response.uploaded_at)}{response.testdata ? " · TESTDATA" : ""}</p>
      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${!only ? "on" : ""}`} onClick={() => setOnly("")}>Alla <span className="count">{p.requirements.length}</span></button>
        {[...counts].map(([a, l]) => <button key={a} className={`chip ${only === a ? "on" : ""}`} onClick={() => setOnly(a)}>{a} <span className="count">{l.length}</span></button>)}
      </div>
      <div style={{ maxHeight: "55vh", overflow: "auto" }}>
        <table className="list small">
          <thead><tr><th>Krav</th><th>Prioritet</th><th>Svar</th><th>Kommentar</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const a = response.answers[r.id];
              return (
                <tr key={r.id}>
                  <td><span className="code">{r.code}</span> {r.title}</td>
                  <td>{prioLabel(r.priority)}</td>
                  <td>{a?.answer ? <span className={`tag ${a.answer === "Stöds ej" ? "warn" : ""}`}>{a.answer}</span> : <span className="faint">Obesvarat</span>}</td>
                  <td className="muted">{a?.comment}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="actions"><button className="btn primary" onClick={onClose}>Stäng</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------ Prisbild
function Prices() {
  const p = useProject();
  const [source, setSource] = useState<"best" | "indikativ" | "offert">("best");
  const [sc, setSc] = useState<Scenario>(DEFAULT_SCENARIO);
  const [a, setA] = useState<number | "">("");
  const [b, setB] = useState<number | "">("");
  const [volOpen, setVolOpen] = useState(false);
  const vols = scenarioVolumes(p.project.volumes ?? DEFAULT_VOLUMES, sc);
  const active = p.projectVendors.filter((x) => x.status !== "out").map((x) => p.vendors.find((v) => v.id === x.vendor_id)!).filter(Boolean);
  const sheetFor = (v: Vendor) => {
    const resp = latestResponse(p.rfx, v.id);
    if (source === "offert") return resp ? { sheet: resp.price, src: "Offert" } : null;
    if (source === "indikativ") return v.indicativePrice ? { sheet: v.indicativePrice, src: v.indicativePrice.testdata ? "Indikativ (testdata)" : "Indikativ" } : null;
    if (resp) return { sheet: resp.price, src: resp.testdata ? "Offert (testdata)" : "Offert" };
    return v.indicativePrice ? { sheet: v.indicativePrice, src: v.indicativePrice.testdata ? "Indikativ (testdata)" : "Indikativ" } : null;
  };
  const cols = active.map((v) => ({ v, s: sheetFor(v) })).map((c) => ({ ...c, cost: c.s ? computeCost(c.s.sheet, vols, sc.years) : null }));
  const priced = cols.filter((c) => c.cost);
  const minTotal = Math.min(...priced.map((c) => c.cost!.total));
  const A = cols.find((c) => c.v.id === a), Bv = cols.find((c) => c.v.id === b);

  return (
    <>
      <div className="split section">
        <div>
          <h2>Prisbild</h2>
          <p className="muted" style={{ marginTop: 12 }}>Årskostnad = pris per kostnadsdrivare x kundens volymer. Indikativa priser kommer från Cavendis tidigare underlag, offerter från inlästa RFI/RFP-svar.</p>
        </div>
        <div className="stack">
          <div className="row" style={{ flexWrap: "wrap", gap: 20 }}>
            <div className="seg">
              {([["best", "Bästa tillgängliga"], ["indikativ", "Indikativ"], ["offert", "Offert"]] as const).map(([k, l]) => <button key={k} className={source === k ? "on" : ""} onClick={() => setSource(k)}>{l}</button>)}
            </div>
            <button className="btn small" onClick={() => setVolOpen(true)}>Kundens volymer</button>
          </div>
          <div className="grid-3" style={{ gap: 16 }}>
            <label className="field"><span>Användare, förändring</span><select value={sc.userChange} onChange={(e) => setSc({ ...sc, userChange: Number(e.target.value) })}>{[-0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.5].map((x) => <option key={x} value={x}>{x > 0 ? "+" : ""}{Math.round(x * 100)} %</option>)}</select></label>
            <label className="field"><span>Transaktioner, förändring</span><select value={sc.transactionChange} onChange={(e) => setSc({ ...sc, transactionChange: Number(e.target.value) })}>{[-0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.5].map((x) => <option key={x} value={x}>{x > 0 ? "+" : ""}{Math.round(x * 100)} %</option>)}</select></label>
            <label className="field"><span>Avtalsperiod</span><select value={sc.years} onChange={(e) => setSc({ ...sc, years: Number(e.target.value) })}>{[3, 5, 7, 10].map((x) => <option key={x} value={x}>{x} år</option>)}</select></label>
          </div>
        </div>
      </div>

      {!priced.length && <div className="notice">Ingen av leverantörerna har prisbild för valt underlag.</div>}
      {priced.length > 0 && (
        <div style={{ overflowX: "auto" }} className="section">
          <table className="list small">
            <thead>
              <tr>
                <th>Kostnadspost</th><th>Prisenhet</th><th style={{ textAlign: "right" }}>Volym/år</th>
                {cols.map((c) => <th key={c.v.id} style={{ textAlign: "right" }}>{c.v.name}<span className="weight" style={{ display: "block", fontWeight: 400, textTransform: "none" }}>{c.s?.src ?? "saknas"}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {COST_DRIVERS.map((d) => (
                <tr key={d.id}>
                  <td>{d.name}</td>
                  <td className="muted">{d.unit}</td>
                  <td className="mono" style={{ textAlign: "right" }}>{d.annual(vols).toLocaleString("sv-SE")}</td>
                  {cols.map((c) => {
                    const l = c.cost?.lines.find((x) => x.id === d.id);
                    return <td key={c.v.id} className="mono" style={{ textAlign: "right" }} title={l?.price != null ? `${l.price} kr ${d.unit}` : "Ej prissatt"}>{l?.price != null ? fmtTkr(l.cost) : <span className="faint">-</span>}</td>;
                  })}
                </tr>
              ))}
              <tr style={{ fontWeight: 600 }}><td colSpan={3}>Löpande kostnad per år</td>{cols.map((c) => <td key={c.v.id} className="mono" style={{ textAlign: "right" }}>{fmtTkr(c.cost?.annual)}</td>)}</tr>
              <tr style={{ fontWeight: 600 }}><td colSpan={3}>Implementation (engång)</td>{cols.map((c) => <td key={c.v.id} className="mono" style={{ textAlign: "right" }}>{fmtTkr(c.cost?.implementation)}</td>)}</tr>
              <tr style={{ fontWeight: 700 }}>
                <td colSpan={3}>Total kostnad {sc.years} år</td>
                {cols.map((c) => <td key={c.v.id} className="mono" style={{ textAlign: "right", color: c.cost && c.cost.total === minTotal ? "var(--petrol)" : undefined }}>{fmtTkr(c.cost?.total)}</td>)}
              </tr>
            </tbody>
          </table>
          <p className="small faint">Leverantörer utan prislista har endast kostnadsnivå: {cols.filter((c) => !c.cost).map((c) => `${c.v.name} (${c.v.costLevel})`).join(", ") || "inga"}.</p>
        </div>
      )}

      {priced.length >= 2 && (
        <div className="section">
          <h3 style={{ marginBottom: 12 }}>Jämför två leverantörer</h3>
          <div className="row" style={{ marginBottom: 16 }}>
            <select value={a} onChange={(e) => setA(Number(e.target.value))} style={{ width: 260 }}><option value="">Leverantör A</option>{priced.map((c) => <option key={c.v.id} value={c.v.id}>{c.v.name}</option>)}</select>
            <select value={b} onChange={(e) => setB(Number(e.target.value))} style={{ width: 260 }}><option value="">Leverantör B</option>{priced.map((c) => <option key={c.v.id} value={c.v.id}>{c.v.name}</option>)}</select>
          </div>
          {A?.cost && Bv?.cost && (
            <table className="list small">
              <thead><tr><th>Kostnadspost</th><th style={{ textAlign: "right" }}>{A.v.name}</th><th style={{ textAlign: "right" }}>{Bv.v.name}</th><th style={{ textAlign: "right" }}>Skillnad (B mot A)</th></tr></thead>
              <tbody>
                {[
                  ["Implementation", A.cost.implementation, Bv.cost.implementation],
                  ["Löpande per år", A.cost.annual, Bv.cost.annual],
                  ["Löpande per månad", A.cost.annual / 12, Bv.cost.annual / 12],
                  [`Total ${sc.years} år`, A.cost.total, Bv.cost.total],
                ].map(([l, x, y]) => (
                  <tr key={l as string} style={{ fontWeight: (l as string).startsWith("Total") ? 700 : 400 }}>
                    <td>{l}</td><td className="mono" style={{ textAlign: "right" }}>{fmtSek(x as number)}</td><td className="mono" style={{ textAlign: "right" }}>{fmtSek(y as number)}</td>
                    <td className="mono" style={{ textAlign: "right" }}>{fmtSek((y as number) - (x as number))}{(x as number) ? ` (${Math.round((100 * ((y as number) - (x as number))) / (x as number))} %)` : ""}</td>
                  </tr>
                ))}
                {A.cost.lines.map((la, i) => {
                  const lb = Bv.cost!.lines[i];
                  if (la.price == null && lb.price == null) return null;
                  return (
                    <tr key={la.id}>
                      <td className="muted">{la.name}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{la.price != null ? `${la.price} kr` : "-"}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{lb.price != null ? `${lb.price} kr` : "-"}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{fmtSek(lb.cost - la.cost)} per år</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {volOpen && (
        <Modal title="Kundens volymer" onClose={() => setVolOpen(false)}>
          <VolumesEditor projectId={p.project.id} volumes={p.project.volumes} onSaved={() => { p.reload(); setVolOpen(false); }} />
        </Modal>
      )}
    </>
  );
}

// ------------------------------------------------------------ RFI/RFP-svar
type UploadResult = { filename: string; ok: boolean; vendor?: string; kind?: string; warnings: string[]; needsVendor?: boolean };

function Responses() {
  const p = useProject();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [chosen, setChosen] = useState<number | "">("");
  const [detail, setDetail] = useState<RfxResponse | null>(null);
  const vendorBy = new Map(p.vendors.map((v) => [v.id, v]));
  const inProject = p.projectVendors.map((x) => vendorBy.get(x.vendor_id)!).filter(Boolean);

  async function upload(files: File[], vendorId?: number) {
    if (!files.length) return;
    setBusy(true);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    if (vendorId) fd.append("vendor_id", String(vendorId));
    try {
      const res = await api.post<UploadResult[]>(`/api/projects/${p.project.id}/rfx-responses`, fd);
      const okR = res.filter((r) => r.ok);
      const need = res.filter((r) => r.needsVendor);
      const failed = res.filter((r) => !r.ok && !r.needsVendor);
      if (okR.length) toast(`${okR.map((r) => `${r.vendor} (${r.kind})`).join(", ")} inläst${okR[0].warnings.length ? `. ${okR[0].warnings[0]}` : ""}`);
      if (failed.length) toast(`${failed[0].filename}: ${failed[0].warnings[0]}`, "error");
      setPendingFiles(need.length ? files.filter((f) => need.some((n) => n.filename === f.name)) : []);
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="split section">
        <div>
          <h2>RFI/RFP-svar</h2>
          <p className="muted" style={{ marginTop: 12 }}>Läs in leverantörernas ifyllda Excel. Leverantören känns igen på namnet i fliken Leverantörsinformation. Ett nytt svar ersätter tidigare svar av samma typ från samma leverantör.</p>
        </div>
        <div className="stack">
          <DropZone accept=".xlsx" onFiles={(f) => upload(f)} label={<><div className="display" style={{ fontSize: 20, color: "var(--ink)" }}>Läs in svar</div><div className="small">{busy ? "Läser in…" : "Släpp en eller flera ifyllda RFI/RFP-filer här"}</div></>} />
          {pendingFiles.length > 0 && (
            <div className="notice warn">
              <p className="small" style={{ margin: "0 0 8px" }}>Kunde inte avgöra leverantör för {pendingFiles.map((f) => f.name).join(", ")}. Välj leverantör:</p>
              <div className="row">
                <select value={chosen} onChange={(e) => setChosen(Number(e.target.value))} style={{ maxWidth: 300 }}>
                  <option value="">Välj leverantör</option>
                  {[...inProject, ...p.vendors.filter((v) => !inProject.includes(v))].map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <button className="btn primary small" disabled={!chosen} onClick={() => upload(pendingFiles, Number(chosen))}>Läs in</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <table className="list">
        <thead><tr><th>Leverantör</th><th>Typ</th><th>Fil</th><th>Besvarade krav</th><th>Must ej uppfyllda</th><th>Prisbild</th><th>Inläst</th><th /></tr></thead>
        <tbody>
          {p.rfx.map((r) => {
            const v = vendorBy.get(r.vendor_id);
            const answered = p.requirements.filter((q) => r.answers[q.id]?.answer).length;
            const mustFail = p.requirements.filter((q: ProjectRequirement) => q.priority === "must" && (!r.answers[q.id]?.answer || r.answers[q.id].answer === "Stöds ej")).length;
            const priced = Object.values(r.price.prices).filter((x) => x != null).length;
            return (
              <tr key={r.id}>
                <td className="title-cell">{v?.name ?? "Okänd"} {r.testdata && <span className="tag warn">Testdata</span>}</td>
                <td>{r.kind}</td>
                <td className="small muted">{r.filename}</td>
                <td className="mono">{answered} / {p.requirements.length}</td>
                <td className="mono" style={{ color: mustFail ? "#a3362b" : undefined }}>{mustFail}</td>
                <td className="small">{priced} poster{r.price.implementation.length ? ", implementation" : ""}</td>
                <td className="small muted">{fmtDate(r.uploaded_at)}</td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <button className="btn ghost small" onClick={() => setDetail(r)}>Visa</button>
                  <button className="btn danger small" onClick={async () => { if (!(await confirmDialog(`Ta bort svaret från ${v?.name}?`))) return; await api.del(`/api/projects/${p.project.id}/rfx-responses/${r.id}`); p.reload(); }}>Ta bort</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!p.rfx.length && <div className="empty">Inga svar inlästa ännu. RFI/RFP-underlaget laddas ner i steg 2.</div>}
      {detail && vendorBy.get(detail.vendor_id) && <AnswersModal response={detail} vendor={vendorBy.get(detail.vendor_id)!} onClose={() => setDetail(null)} />}
    </>
  );
}

// ------------------------------------------------------------ Spec
function Step3Spec() {
  const p = useProject();
  const weightSum = p.dimensions.reduce((a, d) => a + d.weight, 0);
  const spec: SpecDef = {
    purpose: "Bedöma leverantörerna mot kundens krav och prisbild, först indikativt utifrån Cavendis kunskap och sedan slutligt utifrån leverantörernas RFI/RFP-svar.",
    inputs: ["Kravlista med prioritet (steg 2)", "Kundens volymer (steg 2)", "Cavendis leverantörsbibliotek: onepagers, POV och tidigare prisbilder", "Leverantörernas ifyllda RFI/RFP"],
    activities: [
      "Fastställ bedömningsmodellens dimensioner och vikter",
      "Koppla krav till dimensioner, granska AI-förslag",
      "Välj leverantörer till longlist och shortlist",
      "Gör indikativ bedömning och presentera för kunden",
      "Skicka RFI/RFP, läs in svar och gör slutlig bedömning",
    ],
    outputs: ["Indikativ och slutlig poäng per leverantör och dimension → analys i steg 4", "Prisbild och total kostnad per leverantör → analys i steg 4", "Presentationer av indikativ och slutlig bedömning"],
    checks: [
      { label: "Vikterna summerar till 100 %", ok: weightSum === 100 },
      { label: "Alla krav är kopplade till minst en dimension", ok: p.requirements.length > 0 && p.requirements.every((r) => (r.dimension_ids ?? []).length) },
      { label: "Minst tre leverantörer på shortlist", ok: p.projectVendors.filter((x) => x.status === "short").length >= 3 },
      { label: "Alla leverantörer på shortlist har svarat", ok: p.projectVendors.filter((x) => x.status === "short").every((x) => p.rfx.some((r) => r.vendor_id === x.vendor_id)) && p.projectVendors.some((x) => x.status === "short") },
    ],
  };
  return <Spec spec={spec} />;
}
