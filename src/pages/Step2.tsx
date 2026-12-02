import { useEffect, useMemo, useState } from "react";
import { NavLink, useParams, Link } from "react-router-dom";
import { api, download, confirmDialog } from "../api";
import { useProject } from "./ProjectLayout";
import { Modal, PrioritySelect, Spec, groupBy, prioLabel, useToast, fmtDate, type SpecDef } from "../components/ui";
import { PRIORITIES, type AiSuggestion, type Priority, type ProjectRequirement } from "../../shared/types";
import { ANSWER_OPTIONS } from "../../shared/pricing";
import { COST_DRIVERS } from "../../shared/costModel";
import { VolumesEditor } from "../components/Volumes";

export default function Step2() {
  const { tab = "oversikt" } = useParams();
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-2`;
  return (
    <>
      <div className="tabs">
        <NavLink to={base} end className={tab === "oversikt" ? "active" : ""}>Översikt</NavLink>
        <NavLink to={`${base}/krav`}>Kravlista</NavLink>
        <NavLink to={`${base}/mappning`}>Behov ↔ krav</NavLink>
        <NavLink to={`${base}/ai`}>AI-förslag</NavLink>
        <NavLink to={`${base}/rfx`}>RFI / RFP</NavLink>
        <NavLink to={`${base}/checklista`}>Checklista</NavLink>
      </div>
      {tab === "oversikt" && <Overview />}
      {tab === "krav" && <RequirementList />}
      {tab === "mappning" && <Mapping />}
      {tab === "ai" && <AiTab />}
      {tab === "rfx" && <Rfx />}
      {tab === "checklista" && <Step2Spec />}
    </>
  );
}

function useGenerate() {
  const p = useProject();
  const toast = useToast();
  return async () => {
    try {
      const r = await api.post<{ created: number; linked: number }>(`/api/projects/${p.project.id}/requirements/generate`);
      toast(r.created || r.linked ? `${r.created} nya krav skapade, ${r.linked} nya kopplingar till behov` : "Kravlistan är redan i synk med valda behov");
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };
}

function coverage(p: ReturnType<typeof useProject>) {
  const covered = new Set(p.requirements.flatMap((r) => r.need_ids));
  const unmapped = p.selectedNeeds.filter((n) => !covered.has(n.id));
  return { covered, unmapped, pct: p.selectedNeeds.length ? Math.round(((p.selectedNeeds.length - unmapped.length) / p.selectedNeeds.length) * 100) : 0 };
}

// ------------------------------------------------------------ Översikt
function Overview() {
  const p = useProject();
  const generate = useGenerate();
  const base = `/projekt/${p.project.id}/steg-2`;
  const cov = coverage(p);
  const byPrio = PRIORITIES.map((x) => ({ ...x, n: p.requirements.filter((r) => r.priority === x.id).length }));
  const byCat = [...groupBy(p.requirements, (r) => r.category)].sort((a, b) => b[1].length - a[1].length);
  const origins = { mapping: "Från behov", manual: "Manuellt tillagda", ai: "Från AI-förslag" } as const;

  if (!p.requirements.length)
    return (
      <div className="empty card tint">
        <h3>Inga krav ännu</h3>
        <p>
          {p.selectedNeeds.length
            ? `Generera en första kravlista från de ${p.selectedNeeds.length} valda behoven. Varje behov har en grundkoppling till krav i biblioteket.`
            : "Välj behov i steg 1 först."}
        </p>
        {p.selectedNeeds.length > 0 ? <button className="btn primary" onClick={generate}>Generera krav från behov</button> : <Link className="btn" to={`/projekt/${p.project.id}/steg-1/behov`}>Till behov</Link>}
      </div>
    );

  return (
    <>
      <div className="grid-4 section">
        <div className="stat"><div className="num">{p.requirements.length}</div><div className="lbl">krav totalt</div></div>
        {byPrio.map((x) => <div key={x.id} className="stat"><div className="num">{x.n}</div><div className="lbl">{x.label}</div></div>)}
      </div>
      <div className="grid-3">
        <Link to={`${base}/krav`} className="card link">
          <div className="between"><h3>Kravlista</h3><span className="small muted">→</span></div>
          <div className="stack small" style={{ marginTop: 16 }}>
            {byCat.map(([c, l]) => <div key={c} className="between"><span>{c}</span><span className="mono muted">{l.length}</span></div>)}
          </div>
          <div className="stack small" style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
            {Object.entries(origins).map(([k, l]) => <div key={k} className="between"><span className="muted">{l}</span><span className="mono muted">{p.requirements.filter((r) => r.origin === k).length}</span></div>)}
          </div>
        </Link>
        <Link to={`${base}/mappning`} className="card link">
          <div className="between"><h3>Behov ↔ krav</h3><span className="small muted">→</span></div>
          <div className="stat" style={{ margin: "16px 0" }}><div className="num">{cov.pct}%</div><div className="lbl">av valda behov täcks av minst ett krav</div></div>
          {cov.unmapped.length > 0 ? <p className="small"><span className="tag warn">{cov.unmapped.length} behov saknar krav</span></p> : <p className="small muted">Alla behov är täckta.</p>}
          <button className="btn small sea" onClick={(e) => { e.preventDefault(); generate(); }}>Synka med valda behov</button>
        </Link>
        <Link to={`${base}/rfx`} className="card link dark">
          <div className="between"><h3>RFI / RFP</h3><span className="small">→</span></div>
          <p style={{ marginTop: 16 }}>Excel-underlag med kravlista, svarsalternativ och prisbild för licenser, transaktioner, implementation och drift.</p>
        </Link>
      </div>
    </>
  );
}

// ------------------------------------------------------------ Kravlista
function RequirementList() {
  const p = useProject();
  const toast = useToast();
  const generate = useGenerate();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [prio, setPrio] = useState<Priority | "">("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<ProjectRequirement | "new" | null>(null);
  const [fromLib, setFromLib] = useState(false);
  const needById = useMemo(() => new Map(p.allNeeds.map((n) => [n.id, n])), [p.allNeeds]);

  const cats = [...groupBy(p.requirements, (r) => r.category)].map(([c, l]) => [c, l.length] as const);
  const list = p.requirements.filter(
    (r) =>
      (!cat || r.category === cat) &&
      (!prio || r.priority === prio) &&
      (!q || `${r.code} ${r.title} ${r.description} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase())),
  );
  const grouped = groupBy(list, (r) => `${r.category} › ${r.subcategory || "Övrigt"}`);

  async function setPriority(r: ProjectRequirement, priority: Priority) {
    await api.put(`/api/projects/${p.project.id}/requirements/${r.id}`, { priority }).catch((e) => toast(e.message, "error"));
    p.reload();
  }
  async function bulk(body: { priority?: Priority; remove?: boolean }) {
    if (body.remove && !await confirmDialog(`Ta bort ${sel.size} krav?`)) return;
    await api.post(`/api/projects/${p.project.id}/requirements/bulk`, { ids: [...sel], ...body });
    setSel(new Set());
    p.reload();
  }

  return (
    <>
      <div className="section-head">
        <div>
          <h2>Kravlista</h2>
          <p className="muted" style={{ margin: "8px 0 0" }}>Kraven skapas från valda behov via bibliotekets grundkoppling. Komplettera med egna krav eller krav från biblioteket.</p>
        </div>
        <div className="btn-row">
          <button className="btn sea" onClick={generate}>Synka med behov</button>
          <button className="btn" onClick={() => setFromLib(true)}>Från bibliotek</button>
          <button className="btn primary" onClick={() => setEditing("new")}>Nytt krav</button>
        </div>
      </div>

      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${!cat ? "on" : ""}`} onClick={() => setCat(null)}>Alla <span className="count">{p.requirements.length}</span></button>
        {cats.map(([c, n]) => <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(cat === c ? null : c)}>{c} <span className="count">{n}</span></button>)}
      </div>
      <div className="filters">
        <input className="search" placeholder="Sök krav" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={prio} onChange={(e) => setPrio(e.target.value as Priority | "")}>
          <option value="">Alla prioriteter</option>
          {PRIORITIES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        {sel.size > 0 && (
          <div className="row" style={{ marginLeft: "auto" }}>
            <span className="small muted">{sel.size} markerade</span>
            {PRIORITIES.map((x) => <button key={x.id} className="btn small" onClick={() => bulk({ priority: x.id })}>{x.short}</button>)}
            <button className="btn small danger" onClick={() => bulk({ remove: true })}>Ta bort</button>
          </div>
        )}
      </div>

      <table className="list">
        <thead>
          <tr>
            <th style={{ width: 36 }}>
              <input type="checkbox" aria-label="Markera alla" checked={list.length > 0 && list.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(list.map((r) => r.id)) : new Set())} />
            </th>
            <th style={{ width: 70 }}>ID</th><th>Krav</th><th style={{ width: 240 }}>Behov</th><th style={{ width: 190 }}>Prioritet</th><th style={{ width: 70 }} />
          </tr>
        </thead>
        <tbody>
          {[...grouped].map(([g, rows]) => [
            <tr key={g} className="group"><td colSpan={6}>{g}</td></tr>,
            ...rows.map((r) => (
              <tr key={r.id} className={sel.has(r.id) ? "selected" : ""}>
                <td><input type="checkbox" checked={sel.has(r.id)} onChange={() => { const s = new Set(sel); s.has(r.id) ? s.delete(r.id) : s.add(r.id); setSel(s); }} aria-label={`Markera ${r.code}`} /></td>
                <td className="code">{r.code}</td>
                <td>
                  <div className="title-cell">{r.title} {r.origin === "ai" && <span className="tag ai">AI</span>} {r.origin === "manual" && <span className="tag manual">Tillagt</span>}</div>
                  <div className="desc">{r.description}</div>
                </td>
                <td className="small">
                  {r.need_ids.length === 0 ? <span className="faint">Ingen koppling</span> : r.need_ids.map((id) => needById.get(id)).filter(Boolean).map((n) => <div key={n!.id} className="muted" title={n!.description}>{n!.code} {n!.title}</div>)}
                </td>
                <td><PrioritySelect value={r.priority} onChange={(v) => setPriority(r, v)} /></td>
                <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setEditing(r)}>Ändra</button></td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
      {list.length === 0 && <div className="empty">{p.requirements.length ? "Inga krav matchar filtret." : "Inga krav ännu. Klicka på Synka med behov."}</div>}

      {editing && <RequirementForm req={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      {fromLib && <FromLibrary onClose={() => setFromLib(false)} />}
    </>
  );
}

export function RequirementForm({ req, onClose, preset, onSaved }: { req: ProjectRequirement | null; onClose: () => void; preset?: Partial<ProjectRequirement> & { origin?: string }; onSaved?: () => void }) {
  const p = useProject();
  const toast = useToast();
  const init = req ?? preset ?? {};
  const [f, setF] = useState({
    category: init.category ?? "",
    subcategory: init.subcategory ?? "",
    title: init.title ?? "",
    description: init.description ?? "",
    priority: (init.priority ?? "should") as Priority,
    need_ids: init.need_ids ?? [],
  });
  const cats = [...new Set([...p.masterReqs.map((r) => r.category), ...p.requirements.map((r) => r.category)])];
  const subs = [...new Set([...p.masterReqs, ...p.requirements].filter((r) => r.category === f.category).map((r) => r.subcategory))];

  return (
    <Modal title={req ? `Ändra ${req.code}` : "Nytt krav"} onClose={onClose} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (req) await api.put(`/api/projects/${p.project.id}/requirements/${req.id}`, f);
            else await api.post(`/api/projects/${p.project.id}/requirements`, { ...f, origin: preset?.origin });
            onSaved?.();
            await p.reload();
            onClose();
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        <div className="grid-2" style={{ gap: 16 }}>
          <label className="field">
            <span>Kategori</span>
            <input list="req-cats" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
            <datalist id="req-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="field">
            <span>Underkategori</span>
            <input list="req-subs" value={f.subcategory} onChange={(e) => setF({ ...f, subcategory: e.target.value })} />
            <datalist id="req-subs">{subs.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
        </div>
        <label className="field"><span>Rubrik</span><input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field"><span>Kravtext</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Systemet ska …" /></label>
        <div className="field">
          <span className="small muted" style={{ display: "block", marginBottom: 6 }}>Prioritet</span>
          <PrioritySelect value={f.priority} onChange={(priority) => setF({ ...f, priority })} />
        </div>
        <div className="field">
          <span className="small muted" style={{ display: "block", marginBottom: 6 }}>Kopplade behov</span>
          <div className="chips">
            {p.selectedNeeds.map((n) => {
              const on = f.need_ids.includes(n.id);
              return (
                <button type="button" key={n.id} className={`chip ${on ? "on" : ""}`} onClick={() => setF({ ...f, need_ids: on ? f.need_ids.filter((x) => x !== n.id) : [...f.need_ids, n.id] })} title={n.description}>
                  {n.title}
                </button>
              );
            })}
          </div>
        </div>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          {req ? (
            <button type="button" className="btn danger" onClick={async () => { if (!await confirmDialog(`Ta bort ${req.code}?`)) return; await api.del(`/api/projects/${p.project.id}/requirements/${req.id}`); await p.reload(); onClose(); }}>Ta bort</button>
          ) : <span />}
          <div className="btn-row">
            <button type="button" className="btn ghost" onClick={onClose}>Avbryt</button>
            <button className="btn primary">Spara</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function FromLibrary({ onClose }: { onClose: () => void }) {
  const p = useProject();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<number>>(new Set());
  const used = new Set(p.requirements.map((r) => r.source_req_id));
  const avail = p.masterReqs.filter((r) => !used.has(r.id) && (!q || `${r.code} ${r.title} ${r.description} ${r.category} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase())));
  const grouped = groupBy(avail, (r) => r.category);
  return (
    <Modal title="Lägg till från kravbibliotek" onClose={onClose} wide>
      <input className="search" placeholder="Sök" value={q} onChange={(e) => setQ(e.target.value)} autoFocus style={{ marginBottom: 16 }} />
      <div style={{ maxHeight: "55vh", overflow: "auto" }}>
        <table className="list">
          <tbody>
            {[...grouped].map(([c, rows]) => [
              <tr key={c} className="group"><td colSpan={3}>{c}</td></tr>,
              ...rows.map((r) => (
                <tr key={r.id} className={`clickable ${sel.has(r.id) ? "selected" : ""}`} onClick={() => { const s = new Set(sel); s.has(r.id) ? s.delete(r.id) : s.add(r.id); setSel(s); }}>
                  <td style={{ width: 30 }}><input type="checkbox" readOnly checked={sel.has(r.id)} /></td>
                  <td className="code" style={{ width: 60 }}>{r.code}</td>
                  <td><div className="title-cell">{r.title}</div><div className="desc">{r.subcategory} · {r.description}</div></td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
        {avail.length === 0 && <div className="empty">Alla krav i biblioteket finns redan i projektet.</div>}
      </div>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Avbryt</button>
        <button className="btn primary" disabled={!sel.size} onClick={async () => { await api.post(`/api/projects/${p.project.id}/requirements/from-library`, { req_ids: [...sel] }); await p.reload(); onClose(); }}>
          Lägg till {sel.size || ""}
        </button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ Mappning
function Mapping() {
  const p = useProject();
  const toast = useToast();
  const [linking, setLinking] = useState<number | null>(null);
  const cov = coverage(p);
  const reqsByNeed = useMemo(() => {
    const m = new Map<number, ProjectRequirement[]>();
    for (const r of p.requirements) for (const n of r.need_ids) m.set(n, [...(m.get(n) ?? []), r]);
    return m;
  }, [p.requirements]);
  const orphans = p.requirements.filter((r) => r.need_ids.length === 0);
  const groups = groupBy(p.selectedNeeds, (n) => n.category);

  async function save(needId: number, reqIds: Set<number>) {
    try {
      // Uppdatera varje berört krav så att behovet läggs till/tas bort
      for (const r of p.requirements) {
        const has = r.need_ids.includes(needId);
        const want = reqIds.has(r.id);
        if (has !== want) await api.put(`/api/projects/${p.project.id}/requirements/${r.id}`, { need_ids: want ? [...r.need_ids, needId] : r.need_ids.filter((x) => x !== needId) });
      }
      await p.reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const linkNeed = linking != null ? p.selectedNeeds.find((n) => n.id === linking) : null;

  return (
    <>
      <div className="section-head">
        <div>
          <h2>Behov ↔ krav</h2>
          <p className="muted" style={{ margin: "8px 0 0" }}>Varje valt behov ska täckas av minst ett krav. {cov.pct}% täckt.</p>
        </div>
        {cov.unmapped.length > 0 && <span className="tag warn">{cov.unmapped.length} behov utan krav</span>}
      </div>
      <table className="list">
        <thead><tr><th style={{ width: "36%" }}>Behov</th><th>Krav</th><th style={{ width: 90 }} /></tr></thead>
        <tbody>
          {[...groups].map(([c, needs]) => [
            <tr key={c} className="group"><td colSpan={3}>{c}</td></tr>,
            ...needs.map((n) => {
              const rs = reqsByNeed.get(n.id) ?? [];
              return (
                <tr key={n.id}>
                  <td><div className="title-cell">{n.title}</div><div className="code">{n.code}</div></td>
                  <td>
                    {rs.length === 0 ? <span className="tag warn">Saknar krav</span> : (
                      <div className="chips">{rs.map((r) => <span key={r.id} className="chip" style={{ cursor: "default" }} title={r.description}><span className="count">{r.code}</span> {r.title}</span>)}</div>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setLinking(n.id)}>Koppla</button></td>
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
      {orphans.length > 0 && (
        <div className="section" style={{ marginTop: 48 }}>
          <h3 style={{ marginBottom: 12 }}>Krav utan behovskoppling</h3>
          <p className="small muted">Ofta generella krav (leverantör, avtal). Kan kopplas till behov om det är relevant.</p>
          <div className="chips">{orphans.map((r) => <span key={r.id} className="chip" style={{ cursor: "default" }}><span className="count">{r.code}</span> {r.title}</span>)}</div>
        </div>
      )}
      {linkNeed && <LinkModal key={linkNeed.id} title={linkNeed.title} initial={new Set((reqsByNeed.get(linkNeed.id) ?? []).map((r) => r.id))} onClose={() => setLinking(null)} onSave={(s) => save(linkNeed.id, s)} />}
    </>
  );
}

function LinkModal({ title, initial, onClose, onSave }: { title: string; initial: Set<number>; onClose: () => void; onSave: (s: Set<number>) => Promise<void> }) {
  const p = useProject();
  const [sel, setSel] = useState(initial);
  const [q, setQ] = useState("");
  const list = p.requirements.filter((r) => !q || `${r.code} ${r.title} ${r.category} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal title={`Koppla krav: ${title}`} onClose={onClose} wide>
      <input className="search" placeholder="Sök krav" value={q} onChange={(e) => setQ(e.target.value)} autoFocus style={{ marginBottom: 16 }} />
      <div style={{ maxHeight: "50vh", overflow: "auto" }}>
        <table className="list"><tbody>
          {list.map((r) => (
            <tr key={r.id} className={`clickable ${sel.has(r.id) ? "selected" : ""}`} onClick={() => { const s = new Set(sel); s.has(r.id) ? s.delete(r.id) : s.add(r.id); setSel(s); }}>
              <td style={{ width: 30 }}><input type="checkbox" readOnly checked={sel.has(r.id)} /></td>
              <td className="code" style={{ width: 60 }}>{r.code}</td>
              <td><div className="title-cell">{r.title}</div><div className="desc">{r.category} › {r.subcategory}</div></td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Avbryt</button>
        <button className="btn primary" onClick={async () => { await onSave(sel); onClose(); }}>Spara koppling</button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ AI-förslag
interface AiState { created_at: string; summary: string; suggestions: AiSuggestion[] }

function AiTab() {
  const p = useProject();
  const toast = useToast();
  const [state, setState] = useState<AiState | null>(null);
  const [loading, setLoading] = useState(false);
  const [accepting, setAccepting] = useState<AiSuggestion | null>(null);
  const [showDone, setShowDone] = useState(false);
  const reqById = new Map(p.requirements.map((r) => [r.id, r]));
  const needById = new Map(p.allNeeds.map((n) => [n.id, n]));

  useEffect(() => {
    api.get<AiState | null>(`/api/projects/${p.project.id}/ai`).then(setState);
  }, [p.project.id]);

  async function run() {
    setLoading(true);
    try {
      setState(await api.post<AiState>(`/api/projects/${p.project.id}/ai`));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setLoading(false);
    }
  }
  async function mark(s: AiSuggestion, status: AiSuggestion["status"]) {
    await api.put(`/api/projects/${p.project.id}/ai/${s.id}`, { status });
    setState((st) => st && { ...st, suggestions: st.suggestions.map((x) => (x.id === s.id ? { ...x, status } : x)) });
  }

  const open = state?.suggestions.filter((s) => (showDone ? true : (s.status ?? "open") === "open")) ?? [];

  return (
    <>
      <div className="split section">
        <div>
          <h2>AI-förslag</h2>
        </div>
        <div>
          <p>AI granskar kravlistan mot valda behov, mognadsprofil, manuella processer och flaskhalsar och föreslår nya krav eller ändringar. Inget ändras förrän du godkänner ett förslag.</p>
          {!p.aiConfigured ? (
            <div className="notice warn">AI är inte aktiverat på servern. Sätt miljövariabeln <code>ANTHROPIC_API_KEY</code> och starta om servern.</div>
          ) : (
            <div className="btn-row">
              <button className="btn primary" onClick={run} disabled={loading || !p.requirements.length}>{loading ? "Analyserar… (kan ta en minut)" : state ? "Analysera igen" : "Hämta förslag"}</button>
              {state && <span className="small muted">Senaste analys {fmtDate(state.created_at)}</span>}
              {!p.requirements.length && <span className="small muted">Skapa krav först.</span>}
            </div>
          )}
        </div>
      </div>

      {state && (
        <>
          <div className="notice section" style={{ marginBottom: 32 }}>{state.summary}</div>
          <div className="between" style={{ marginBottom: 16 }}>
            <h3>{state.suggestions.filter((s) => (s.status ?? "open") === "open").length} öppna förslag</h3>
            <label className="row small"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Visa hanterade</label>
          </div>
          <div className="stack">
            {open.map((s) => {
              const target = s.target_requirement_id ? reqById.get(s.target_requirement_id) : null;
              const done = (s.status ?? "open") !== "open";
              return (
                <div key={s.id} className="card" style={{ opacity: done ? 0.55 : 1 }}>
                  <div className="between" style={{ alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <div className="row small" style={{ marginBottom: 6 }}>
                        <span className="tag ai">{s.kind === "add" ? "Nytt krav" : `Ändra ${target?.code ?? ""}`}</span>
                        <span className="muted">{s.category} › {s.subcategory}</span>
                        <span className="muted">· {prioLabel(s.priority)}</span>
                        {done && <span className="tag manual">{s.status === "accepted" ? "Godkänt" : "Avfärdat"}</span>}
                      </div>
                      <div className="title-cell" style={{ fontSize: 17 }}>{s.title}</div>
                      {target && <div className="desc" style={{ textDecoration: "line-through", marginTop: 4 }}>{target.description}</div>}
                      <div style={{ marginTop: 4 }}>{s.description}</div>
                      <div className="desc" style={{ marginTop: 10 }}><strong>Motivering:</strong> {s.rationale}</div>
                      {s.need_ids.length > 0 && <div className="small faint" style={{ marginTop: 6 }}>Behov: {s.need_ids.map((id) => needById.get(id)?.title).filter(Boolean).join(", ")}</div>}
                    </div>
                    {!done && (
                      <div className="btn-row" style={{ marginLeft: 24 }}>
                        <button className="btn ghost small" onClick={() => mark(s, "dismissed")}>Avfärda</button>
                        <button className="btn primary small" onClick={() => setAccepting(s)}>{s.kind === "add" ? "Lägg till" : "Granska ändring"}</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      {accepting && (
        <RequirementForm
          req={accepting.kind === "change" && accepting.target_requirement_id ? { ...reqById.get(accepting.target_requirement_id)!, title: accepting.title, description: accepting.description, priority: accepting.priority, category: accepting.category, subcategory: accepting.subcategory, need_ids: [...new Set([...(reqById.get(accepting.target_requirement_id)?.need_ids ?? []), ...accepting.need_ids])] } : null}
          preset={{ ...accepting, origin: "ai" } as never}
          onClose={() => setAccepting(null)}
          onSaved={() => mark(accepting, "accepted")}
          key={accepting.id}
        />
      )}
    </>
  );
}

// ------------------------------------------------------------ RFI / RFP
function Rfx() {
  const p = useProject();
  const toast = useToast();
  const must = p.requirements.filter((r) => r.priority === "must").length;
  const dl = (kind: "RFI" | "RFP") => download(`/api/projects/${p.project.id}/rfx?kind=${kind}`, `${kind}.xlsx`).catch((e) => toast(e.message, "error"));
  const contents = (kind: "RFI" | "RFP") => (
    <ul className="small">
      <li>Instruktioner och leverantörsinformation</li>
      <li>{p.requirements.length} krav ({must} must have) med svarsalternativ</li>
      <li>Prisbilaga{kind === "RFI" ? " (indikativ)" : ""}: implementation och {COST_DRIVERS.length} kostnadsdrivare</li>
      <li>Kundens volymer och sammanställning av total kostnad över 5 år</li>
    </ul>
  );
  return (
    <>
      <div className="split section">
        <h2>RFI / RFP</h2>
        <div>
          <p>Underlaget genereras som Excel från aktuell kravlista och kundens volymer. Leverantören svarar i gula fält. Svaren läses in i steg 3 för slutgiltig bedömning.</p>
          <div className="notice small">Volymerna nedan är testdata tills de har justerats för kunden. De styr årskostnaden i prisbilagan och i jämförelserna i steg 3 och 4.</div>
        </div>
      </div>
      <div className="grid-2 section">
        <div className="card">
          <h3>RFI</h3>
          <p className="muted">Marknadsundersökning. Kravlista och indikativ prisbild.</p>
          {contents("RFI")}
          <button className="btn primary" onClick={() => dl("RFI")} disabled={!p.requirements.length}>Ladda ner RFI</button>
        </div>
        <div className="card dark">
          <h3>RFP</h3>
          <p style={{ color: "var(--sea)" }}>Offertförfrågan. Fullständig kravlista och bindande prisbild.</p>
          {contents("RFP")}
          <button className="btn" onClick={() => dl("RFP")} disabled={!p.requirements.length}>Ladda ner RFP</button>
        </div>
      </div>
      <div className="grid-2">
        <div>
          <h3 style={{ marginBottom: 12 }}>Kundens volymer</h3>
          <VolumesEditor projectId={p.project.id} volumes={p.project.volumes} onSaved={() => p.reload()} />
        </div>
        <div>
          <h3 style={{ marginBottom: 12 }}>Svarsalternativ per krav</h3>
          <div className="chips" style={{ marginBottom: 32 }}>{ANSWER_OPTIONS.map((a) => <span key={a} className="chip" style={{ cursor: "default" }}>{a}</span>)}</div>
          <h3 style={{ marginBottom: 12 }}>Kostnadsdrivare i prisbilagan</h3>
          {[...groupBy(COST_DRIVERS, (d) => d.group)].map(([g, ds]) => (
            <div key={g} className="small" style={{ marginBottom: 10 }}>
              <strong>{g}:</strong> <span className="muted">{ds.map((d) => `${d.name} (${d.unit})`).join(", ")}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------ Spec
function Step2Spec() {
  const p = useProject();
  const cov = coverage(p);
  const spec: SpecDef = {
    purpose: "Översätta behov och nuläge till en prioriterad, verifierbar kravlista och ett RFI/RFP-underlag som leverantörer kan besvara.",
    inputs: ["Valda behov från steg 1 (grundkoppling till kravbiblioteket)", "Mognadsprofil, manuella processer och flaskhalsar från steg 1", "Cavendis kravbibliotek"],
    activities: [
      "Generera krav från valda behov",
      "Komplettera med egna krav och krav från biblioteket",
      "Granska AI-förslag på nya krav och ändringar",
      "Prioritera varje krav (Must / Should / Nice to have) och kategorisera",
      "Säkerställ att alla behov täcks av minst ett krav",
      "Generera RFI/RFP i Excel",
    ],
    outputs: ["Kravlista med prioritet och kategori → bedömningsmodell i steg 3", "RFI/RFP-underlag (Excel) → utskick till leverantörer", "Spårbarhet behov ↔ krav → rapport i steg 4"],
    checks: [
      { label: "Kravlista skapad", ok: p.requirements.length > 0 },
      { label: "Alla valda behov täcks av minst ett krav", ok: p.selectedNeeds.length > 0 && cov.unmapped.length === 0 },
      { label: "Must have utgör högst 50 % av kraven", ok: p.requirements.length > 0 && p.requirements.filter((r) => r.priority === "must").length / p.requirements.length <= 0.5 },
      { label: "Alla krav har kategori och underkategori", ok: p.requirements.length > 0 && p.requirements.every((r) => r.category && r.subcategory) },
    ],
  };
  return <Spec spec={spec} />;
}
