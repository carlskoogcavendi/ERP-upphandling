import { useMemo, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { api, download, confirmDialog } from "../api";
import { useProject } from "./ProjectLayout";
import { DropZone, MaturityBars, Modal, Spec, fmtDate, groupBy, useToast, type SpecDef } from "../components/ui";
import { ASSESSMENT_AREAS, areaAverages, isManual, type AssessmentData } from "../../shared/assessment";
import { HANDLING } from "../../shared/processes";
import type { Need } from "../../shared/types";

export default function Step1() {
  const { tab = "oversikt" } = useParams();
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-1`;
  return (
    <>
      <div className="tabs">
        <NavLink to={base} end className={tab === "oversikt" ? "active" : ""}>Översikt</NavLink>
        <NavLink to={`${base}/behov`}>Behov</NavLink>
        <NavLink to={`${base}/nulage`}>Nuläge</NavLink>
        <NavLink to={`${base}/checklista`}>Checklista</NavLink>
        <span className="spacer" />
        <div className="tab-actions">
          <Link className="btn small primary" to={`/projekt/${p.project.id}/presentation`}>Generera presentation</Link>
        </div>
      </div>
      {tab === "oversikt" && <Overview />}
      {tab === "behov" && <Needs />}
      {tab === "nulage" && <Current />}
      {tab === "checklista" && <Step1Spec />}
    </>
  );
}

// ------------------------------------------------------------ Översikt
function Overview() {
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-1`;
  const byCat = groupBy(p.selectedNeeds, (n) => n.category);
  const areas = areaAverages(p.responses.map((r) => r.data));
  const manual = p.responses.flatMap((r) => r.data.manualProcesses.filter(isManual));
  const hours = manual.reduce((a, m) => a + (m.hoursPerWeek ?? 0), 0);
  return (
    <div className="grid-2">
      <Link to={`${base}/behov`} className="card link">
        <div className="between"><h3>Behov</h3><span className="small muted">Zooma in →</span></div>
        <div className="row" style={{ gap: 40, margin: "16px 0 24px" }}>
          <div className="stat"><div className="num">{p.selectedNeeds.length}</div><div className="lbl">valda av {p.library.length + p.custom.length}</div></div>
          <div className="stat"><div className="num">{byCat.size}</div><div className="lbl">kategorier</div></div>
        </div>
        <div className="stack small">
          {[...byCat].sort((a, b) => b[1].length - a[1].length).map(([c, list]) => (
            <div key={c} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
              <span>{c}</span><span className="mono muted">{list.length}</span>
            </div>
          ))}
          {byCat.size === 0 && <p className="muted">Inga behov valda ännu.</p>}
        </div>
      </Link>
      <Link to={`${base}/nulage`} className="card link">
        <div className="between"><h3>Nuläge</h3><span className="small muted">Zooma in →</span></div>
        <div className="row" style={{ gap: 40, margin: "16px 0 24px" }}>
          <div className="stat"><div className="num">{p.responses.length}</div><div className="lbl">respondenter</div></div>
          <div className="stat"><div className="num">{manual.length}</div><div className="lbl">manuella processer</div></div>
          <div className="stat"><div className="num">{Math.round(hours)}</div><div className="lbl">timmar/vecka manuellt</div></div>
        </div>
        {p.responses.length ? <MaturityBars data={areas} showRange={false} /> : <p className="muted">Ingen självskattning inläst ännu.</p>}
      </Link>
    </div>
  );
}

// ------------------------------------------------------------ Behov
function Needs() {
  const p = useProject();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [show, setShow] = useState<"alla" | "valda" | "ej">("alla");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const categories = useMemo(() => [...groupBy(p.allNeeds, (n) => n.category)].map(([c, l]) => ({ c, total: l.length, sel: l.filter((n) => p.selected.has(n.id)).length })), [p.allNeeds, p.selected]);

  const filtered = p.allNeeds.filter((n) => {
    if (cat && n.category !== cat) return false;
    if (show === "valda" && !p.selected.has(n.id)) return false;
    if (show === "ej" && p.selected.has(n.id)) return false;
    if (q && !`${n.code} ${n.title} ${n.description} ${n.subcategory}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const groups = groupBy(filtered, (n) => n.category);

  async function toggle(ids: number[], selected: boolean) {
    setBusy(true);
    try {
      await api.post(`/api/projects/${p.project.id}/needs/select`, { need_ids: ids, selected });
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function promote(n: Need) {
    await api.put(`/api/needs/${n.id}`, { promote: true });
    toast(`${n.title} finns nu i gemensam longlist`);
    p.reload();
  }

  return (
    <>
      <div className="section-head">
        <div>
          <h2>Behov</h2>
          <p className="muted" style={{ margin: "8px 0 0" }}>Markera de behov som är relevanta för {p.project.customer}. Valda behov blir grund för kraven i steg 2.</p>
        </div>
        <button className="btn sea" onClick={() => setAdding(true)}>Lägg till eget behov</button>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${cat === null ? "on" : ""}`} onClick={() => setCat(null)}>Alla <span className="count">{p.selected.size}/{p.allNeeds.length}</span></button>
        {categories.map(({ c, total, sel }) => (
          <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(cat === c ? null : c)}>
            {c} <span className="count">{sel}/{total}</span>
          </button>
        ))}
      </div>
      <div className="filters">
        <input className="search" placeholder="Sök behov" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
          <option value="alla">Visa alla</option>
          <option value="valda">Endast valda</option>
          <option value="ej">Ej valda</option>
        </select>
        <span className="small muted">{filtered.length} behov</span>
      </div>

      <table className="list">
        <thead>
          <tr><th style={{ width: 40 }} /><th style={{ width: 80 }}>ID</th><th>Behov</th><th style={{ width: 200 }}>Underkategori</th><th style={{ width: 120 }} /></tr>
        </thead>
        <tbody>
          {[...groups].map(([c, list]) => {
            const allSel = list.every((n) => p.selected.has(n.id));
            return [
              <tr key={c} className="group">
                <td colSpan={4}>{c}</td>
                <td style={{ textAlign: "right" }}>
                  <button className="btn ghost small" disabled={busy} onClick={() => toggle(list.map((n) => n.id), !allSel)}>
                    {allSel ? "Avmarkera alla" : "Välj alla"}
                  </button>
                </td>
              </tr>,
              ...list.map((n) => {
                const on = p.selected.has(n.id);
                return (
                  <tr key={n.id} className={`clickable ${on ? "selected" : ""}`} onClick={() => !busy && toggle([n.id], !on)}>
                    <td><input type="checkbox" checked={on} readOnly aria-label={`Välj ${n.title}`} /></td>
                    <td className="code">{n.code}</td>
                    <td>
                      <div className="title-cell">{n.title} {n.project_id && <span className="tag manual">Eget</span>}</div>
                      <div className="desc">{n.description}</div>
                    </td>
                    <td className="small muted">{n.subcategory}</td>
                    <td style={{ textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                      {n.project_id && <button className="btn ghost small" onClick={() => promote(n)} title="Lägg till i gemensam longlist">Till longlist</button>}
                    </td>
                  </tr>
                );
              }),
            ];
          })}
        </tbody>
      </table>
      {filtered.length === 0 && <div className="empty">Inga behov matchar filtret.</div>}

      {adding && <NeedForm needs={p.allNeeds} onClose={() => setAdding(false)} projectId={p.project.id} onSaved={() => p.reload()} />}
    </>
  );
}

/** Kategori -> underkategorier, hämtat från befintliga behov (longlist + projektets egna). */
export function needStructure(needs: Need[]) {
  const m = new Map<string, Set<string>>();
  for (const n of needs) {
    if (!m.has(n.category)) m.set(n.category, new Set());
    if (n.subcategory) m.get(n.category)!.add(n.subcategory);
  }
  return [...m].sort((a, b) => a[0].localeCompare(b[0], "sv")).map(([c, subs]) => ({ category: c, subs: [...subs].sort((a, b) => a.localeCompare(b, "sv")) }));
}

export function NeedForm({ needs, onClose, onSaved, projectId, need }: { needs: Need[]; onClose: () => void; onSaved: () => void; projectId?: number; need?: Need }) {
  const structure = needStructure(needs);
  const first = structure[0];
  const [f, setF] = useState({
    category: need?.category ?? first?.category ?? "",
    subcategory: need?.subcategory ?? first?.subs[0] ?? "",
    title: need?.title ?? "",
    description: need?.description ?? "",
  });
  const subs = structure.find((x) => x.category === f.category)?.subs ?? [];
  const toast = useToast();
  return (
    <Modal title={need ? "Redigera behov" : projectId ? "Eget behov" : "Nytt behov"} onClose={onClose}>
      {projectId && <p className="muted small">Behovet läggs till i detta projekt. Du kan senare lyfta in det i den gemensamma longlisten.</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (need) await api.put(`/api/needs/${need.id}`, f);
            else await api.post("/api/needs", { ...f, project_id: projectId ?? null });
            onSaved();
            onClose();
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        <div className="grid-2" style={{ gap: 16 }}>
          <label className="field">
            <span>Kategori</span>
            <select required value={f.category} onChange={(e) => {
              const c = e.target.value;
              setF({ ...f, category: c, subcategory: structure.find((x) => x.category === c)?.subs[0] ?? "" });
            }}>
              {structure.map((x) => <option key={x.category} value={x.category}>{x.category}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Underkategori</span>
            <select required value={f.subcategory} onChange={(e) => setF({ ...f, subcategory: e.target.value })}>
              {subs.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Rubrik</span><input required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field"><span>Beskrivning</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Avbryt</button>
          <button className="btn primary">Spara</button>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------ Nuläge
const IMPACT_ORDER: Record<string, number> = { Hög: 0, Medel: 1, Låg: 2 };

function Current() {
  const p = useProject();
  const toast = useToast();
  const [only, setOnly] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [detail, setDetail] = useState<AssessmentData | null>(null);

  const responses = only ? p.responses.filter((r) => r.id === only) : p.responses;
  const data = responses.map((r) => r.data);
  const areas = areaAverages(data);
  const allProcesses = data.flatMap((d) => d.manualProcesses.map((m) => ({ ...m, who: d.respondent.name })));
  const manual = allProcesses.filter(isManual).sort((a, b) => (b.hoursPerWeek ?? 0) - (a.hoursPerWeek ?? 0));
  const bottlenecks = data.flatMap((d) => d.bottlenecks.map((b) => ({ ...b, who: d.respondent.name }))).sort((a, b) => (IMPACT_ORDER[a.impact] ?? 3) - (IMPACT_ORDER[b.impact] ?? 3));

  async function upload(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    try {
      const res = await api.post<{ filename: string; ok: boolean; warnings: string[]; respondent?: string }[]>(`/api/projects/${p.project.id}/assessment/upload`, fd);
      const failed = res.filter((r) => !r.ok);
      const warn = res.flatMap((r) => r.warnings.map((w) => `${r.filename}: ${w}`));
      if (failed.length) toast(`Kunde inte läsa ${failed.map((f) => f.filename).join(", ")}: ${failed[0].warnings[0]}`, "error");
      else toast(`${res.length} fil(er) inlästa${warn.length ? ` · ${warn.length} varning(ar): ${warn[0]}` : ""}`);
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <div className="split section">
        <div>
          <h2>Nuläge</h2>
          <p className="muted" style={{ marginTop: 12 }}>
            En kort självskattning ({ASSESSMENT_AREAS.length} områden, {ASSESSMENT_AREAS.reduce((a, b) => a + b.statements.length, 0)} påståenden) samt manuella processer och flaskhalsar.
            Skicka filen till flera personer hos kunden. Svaren slås ihop.
          </p>
        </div>
        <div className="grid-2" style={{ gap: 24 }}>
          <div className="card tint">
            <div className="display" style={{ fontSize: 20, marginBottom: 8 }}>1. Skicka ut</div>
            <p className="small">Ladda ner Excel-mallen och skicka till respondenterna hos kunden.</p>
            <button className="btn primary" onClick={() => download(`/api/projects/${p.project.id}/assessment/template`, "nulage.xlsx").catch((e) => toast(e.message, "error"))}>
              Ladda ner mall
            </button>
          </div>
          <div>
            <DropZone
              accept=".xlsx"
              onFiles={upload}
              label={
                <>
                  <div className="display" style={{ fontSize: 20, color: "var(--ink)" }}>2. Läs in svar</div>
                  <div className="small">{uploading ? "Läser in…" : "Släpp ifyllda filer här eller klicka för att välja"}</div>
                </>
              }
            />
          </div>
        </div>
      </div>

      {p.responses.length > 0 && (
        <>
          <div className="section">
            <div className="section-head"><h3>Respondenter</h3></div>
            <table className="list">
              <thead><tr><th>Namn</th><th>Roll</th><th>Avdelning</th><th>Fil</th><th>Inläst</th><th /></tr></thead>
              <tbody>
                {p.responses.map((r) => (
                  <tr key={r.id}>
                    <td className="title-cell"><button className="btn ghost small" style={{ fontFamily: "var(--body)", textTransform: "none", fontSize: 15, padding: 0 }} onClick={() => setDetail(r.data)}>{r.data.respondent.name || "(namn saknas)"}</button></td>
                    <td>{r.data.respondent.role}</td>
                    <td>{r.data.respondent.department}</td>
                    <td className="small muted">{r.filename}</td>
                    <td className="small muted">{fmtDate(r.uploaded_at)}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        className="btn danger small"
                        onClick={async () => {
                          if (!await confirmDialog(`Ta bort svaret från ${r.data.respondent.name || r.filename}?`)) return;
                          await api.del(`/api/projects/${p.project.id}/assessment/${r.id}`);
                          p.reload();
                        }}
                      >
                        Ta bort
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="section">
            <div className="section-head">
              <h3>Mognadsprofil</h3>
              <div className="chips">
                <button className={`chip ${only === null ? "on" : ""}`} onClick={() => setOnly(null)}>Alla ({p.responses.length})</button>
                {p.responses.map((r) => (
                  <button key={r.id} className={`chip ${only === r.id ? "on" : ""}`} onClick={() => setOnly(only === r.id ? null : r.id)}>{r.data.respondent.name || r.filename}</button>
                ))}
              </div>
            </div>
            <p className="small muted">Stapeln visar snitt (1-5). Linjen visar spannet mellan respondenternas svar. Långa linjer betyder olika uppfattning.</p>
            <div style={{ maxWidth: 900 }}><MaturityBars data={areas} /></div>
          </div>

          <div className="grid-2 section">
            <div>
              <h3 style={{ marginBottom: 16 }}>Manuella processer</h3>
              <AutomationTable processes={allProcesses} />
              {manual.length === 0 && <p className="muted">Inga angivna.</p>}
              <table className="list">
                <tbody>
                  {manual.map((m, i) => (
                    <tr key={i}>
                      <td>
                        <div className="title-cell">{m.process}</div>
                        <div className="desc">{[m.area, m.handling, m.frequency, m.system, m.who].filter(Boolean).join(" · ")}{m.comment ? `: ${m.comment}` : ""}</div>
                      </td>
                      <td className="mono" style={{ textAlign: "right", whiteSpace: "nowrap" }}>{m.hoursPerWeek != null ? `${m.hoursPerWeek} h/v` : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 style={{ marginBottom: 16 }}>Flaskhalsar</h3>
              {bottlenecks.length === 0 && <p className="muted">Inga angivna.</p>}
              <table className="list">
                <tbody>
                  {bottlenecks.map((b, i) => (
                    <tr key={i}>
                      <td>
                        <div className="title-cell">{b.description}</div>
                        <div className="desc">{[b.area, b.who].filter(Boolean).join(" · ")}{b.consequence ? `: ${b.consequence}` : ""}</div>
                      </td>
                      <td style={{ textAlign: "right" }}>{b.impact && <span className={`tag ${b.impact === "Hög" ? "warn" : ""}`}>{b.impact}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {detail && <ResponseDetail data={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

/** Antal arbetsmoment per processområde och hantering. */
function AutomationTable({ processes }: { processes: { area: string; handling?: string }[] }) {
  const rated = processes.filter((p) => p.handling);
  if (!rated.length) return null;
  const areas = [...groupBy(rated, (p) => p.area || "Övrigt")];
  const cols = HANDLING.filter((h) => h !== "Ej aktuellt");
  return (
    <table className="list small" style={{ marginBottom: 24 }}>
      <thead>
        <tr><th>Processområde</th>{cols.map((c) => <th key={c} style={{ textAlign: "right" }}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {areas.map(([a, list]) => (
          <tr key={a}>
            <td>{a}</td>
            {cols.map((c) => <td key={c} className="mono" style={{ textAlign: "right" }}>{list.filter((p) => p.handling === c).length || ""}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ResponseDetail({ data, onClose }: { data: AssessmentData; onClose: () => void }) {
  return (
    <Modal title={data.respondent.name || "Svar"} onClose={onClose} wide>
      <p className="muted">{[data.respondent.role, data.respondent.department, data.respondent.date].filter(Boolean).join(" · ")}</p>
      <table className="list">
        <tbody>
          {ASSESSMENT_AREAS.map((a) => [
            <tr key={a.id} className="group"><td colSpan={3}>{a.name}</td></tr>,
            ...a.statements.map((s) => (
              <tr key={s.id}>
                <td>{s.text}{data.scores[s.id]?.comment && <div className="desc">{data.scores[s.id].comment}</div>}</td>
                <td className="mono" style={{ textAlign: "right", fontWeight: 600 }}>{data.scores[s.id]?.score ?? "-"}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
      <div className="actions"><button className="btn" onClick={onClose}>Stäng</button></div>
    </Modal>
  );
}

// ------------------------------------------------------------ Spec
function Step1Spec() {
  const p = useProject();
  const spec: SpecDef = {
    purpose: "Skapa en gemensam bild av kundens behov och nuläge. Resultatet är grunden för kravställningen och presenteras för kunden.",
    inputs: ["Cavendis longlist av behov", "Kundens självskattning (Excel), en per respondent", "Intervjuer och workshops (dokumenteras som egna behov)"],
    activities: [
      "Välj relevanta behov ur longlisten, komplettera med kundspecifika behov",
      "Skicka självskattningen till nyckelpersoner (ekonomi, logistik, IT, ledning)",
      "Läs in svaren och analysera mognad, manuella processer och flaskhalsar",
      "Presentera nuläge och behov för kunden",
    ],
    outputs: ["Valda behov → kravgenerering i steg 2", "Mognadsprofil, manuella processer och flaskhalsar → AI-förslag och prioritering i steg 2", "Presentation av nuläge och behov"],
    checks: [
      { label: "Minst ett behov valt", ok: p.selectedNeeds.length > 0 },
      { label: "Minst ett behov inom varje relevant kategori", ok: new Set(p.selectedNeeds.map((n) => n.category)).size >= 3 },
      { label: "Självskattning inläst från minst två respondenter", ok: p.responses.length >= 2 },
      { label: "Manuella processer eller flaskhalsar dokumenterade", ok: p.responses.some((r) => r.data.manualProcesses.length + r.data.bottlenecks.length > 0) },
    ],
  };
  return <Spec spec={spec} />;
}
