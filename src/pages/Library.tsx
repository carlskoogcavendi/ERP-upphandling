import { useCallback, useEffect, useMemo, useState } from "react";
import { api, confirmDialog } from "../api";
import { DropZone, Modal, PrioritySelect, groupBy, prioLabel, useToast } from "../components/ui";
import type { MasterRequirement, Need, Priority, Vendor } from "../../shared/types";
import { Dots, VendorEditor, VendorOnePager } from "../components/vendor";
import { STANDARD_DIMENSIONS } from "../../shared/vendors-seed";

type Tab = "behov" | "krav" | "leverantorer" | "import";

export default function Library() {
  const [tab, setTab] = useState<Tab>("behov");
  const [needs, setNeeds] = useState<Need[]>([]);
  const [reqs, setReqs] = useState<MasterRequirement[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const toast = useToast();
  const reload = useCallback(async () => {
    try {
      const [n, r, v] = await Promise.all([api.get<Need[]>("/api/needs"), api.get<MasterRequirement[]>("/api/requirements"), api.get<Vendor[]>("/api/vendors")]);
      setNeeds(n);
      setReqs(r);
      setVendors(v);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }, [toast]);
  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <div className="page">
      <div className="split section">
        <h1>Bibliotek</h1>
        <p style={{ fontSize: 17 }}>
          Cavendis gemensamma longlist av behov, kravbibliotek och grundkopplingen mellan dem, samt leverantörsbiblioteket med
          Cavendis point of view. Biblioteket gäller alla projekt och uppdateras över tid.
        </p>
      </div>
      <div className="tabs">
        {(["behov", "krav", "leverantorer", "import"] as Tab[]).map((t) => (
          <button key={t} className={`tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
            {t === "behov" ? `Behov (${needs.length})` : t === "krav" ? `Krav (${reqs.length})` : t === "leverantorer" ? `Leverantörer (${vendors.length})` : "Importera"}
          </button>
        ))}
      </div>
      {tab === "behov" && <NeedsLib needs={needs} reqs={reqs} reload={reload} />}
      {tab === "krav" && <ReqLib reqs={reqs} needs={needs} reload={reload} />}
      {tab === "leverantorer" && <VendorLib vendors={vendors} reload={reload} />}
      {tab === "import" && <Import reload={reload} />}
    </div>
  );
}

function NeedsLib({ needs, reqs, reload }: { needs: Need[]; reqs: MasterRequirement[]; reload: () => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [editing, setEditing] = useState<Need | "new" | null>(null);
  const reqById = new Map(reqs.map((r) => [r.id, r]));
  const cats = [...groupBy(needs, (n) => n.category)];
  const list = needs.filter((n) => (!cat || n.category === cat) && (!q || `${n.code} ${n.title} ${n.description}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${!cat ? "on" : ""}`} onClick={() => setCat(null)}>Alla <span className="count">{needs.length}</span></button>
        {cats.map(([c, l]) => <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(cat === c ? null : c)}>{c} <span className="count">{l.length}</span></button>)}
      </div>
      <div className="filters">
        <input className="search" placeholder="Sök behov" value={q} onChange={(e) => setQ(e.target.value)} />
        <span style={{ marginLeft: "auto" }} />
        <button className="btn primary" onClick={() => setEditing("new")}>Nytt behov</button>
      </div>
      <table className="list">
        <thead><tr><th style={{ width: 80 }}>ID</th><th>Behov</th><th style={{ width: 180 }}>Underkategori</th><th style={{ width: 300 }}>Kopplade krav</th><th style={{ width: 70 }} /></tr></thead>
        <tbody>
          {[...groupBy(list, (n) => n.category)].map(([c, rows]) => [
            <tr key={c} className="group"><td colSpan={5}>{c}</td></tr>,
            ...rows.map((n) => (
              <tr key={n.id}>
                <td className="code">{n.code}</td>
                <td><div className="title-cell">{n.title}</div><div className="desc">{n.description}</div></td>
                <td className="small muted">{n.subcategory}</td>
                <td className="small">{(n.requirement_ids ?? []).map((id) => reqById.get(id)).filter(Boolean).map((r) => <div key={r!.id} className="muted">{r!.code} {r!.title}</div>)}</td>
                <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setEditing(n)}>Ändra</button></td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
      {editing && <NeedEditor need={editing === "new" ? null : editing} needs={needs} reqs={reqs} categories={cats.map(([c]) => c)} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}

const NEW = "__ny__";

function NeedEditor({ need, needs, reqs, categories, onClose, onSaved }: { need: Need | null; needs: Need[]; reqs: MasterRequirement[]; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [newSub, setNewSub] = useState(false);
  const [f, setF] = useState({ code: need?.code ?? "", category: need?.category ?? "", subcategory: need?.subcategory ?? "", title: need?.title ?? "", description: need?.description ?? "", requirement_ids: need?.requirement_ids ?? [] });
  const [q, setQ] = useState("");
  const subsFor = [...new Set(needs.filter((n) => n.category === f.category && n.subcategory).map((n) => n.subcategory))].sort((a, b) => a.localeCompare(b, "sv"));
  const sel = new Set(f.requirement_ids);
  const shown = reqs.filter((r) => sel.has(r.id) || (q && `${r.code} ${r.title} ${r.category} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Modal title={need ? `Ändra ${need.code}` : "Nytt behov"} onClose={onClose} wide>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (need) await api.put(`/api/needs/${need.id}`, f);
            else await api.post("/api/needs", f);
            onSaved();
            onClose();
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        <div className="grid-3" style={{ gap: 16 }}>
          <label className="field"><span>ID (tomt = automatiskt)</span><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>
          <label className="field"><span>Kategori</span><input list="lib-cats" required value={f.category} onChange={(e) => { setNewSub(false); setF({ ...f, category: e.target.value, subcategory: "" }); }} /><datalist id="lib-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label className="field">
            <span>Underkategori</span>
            {newSub || !subsFor.length ? (
              <input required autoFocus={newSub} placeholder="Ny underkategori" value={f.subcategory} onChange={(e) => setF({ ...f, subcategory: e.target.value })} />
            ) : (
              <select required value={f.subcategory} onChange={(e) => (e.target.value === NEW ? (setNewSub(true), setF({ ...f, subcategory: "" })) : setF({ ...f, subcategory: e.target.value }))}>
                {!subsFor.includes(f.subcategory) && <option value="">Välj underkategori</option>}
                {subsFor.map((s) => <option key={s} value={s}>{s}</option>)}
                <option value={NEW}>+ Ny underkategori</option>
              </select>
            )}
          </label>
        </div>
        <label className="field"><span>Rubrik</span><input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field"><span>Beskrivning</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div className="field">
          <span className="small muted" style={{ display: "block", marginBottom: 6 }}>Grundkoppling till krav ({sel.size})</span>
          <input placeholder="Sök krav att koppla" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
          <div className="chips">
            {shown.slice(0, 30).map((r) => (
              <button type="button" key={r.id} className={`chip ${sel.has(r.id) ? "on" : ""}`} onClick={() => setF({ ...f, requirement_ids: sel.has(r.id) ? f.requirement_ids.filter((x) => x !== r.id) : [...f.requirement_ids, r.id] })}>
                <span className="count">{r.code}</span> {r.title}
              </button>
            ))}
          </div>
        </div>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          {need ? <button type="button" className="btn danger" onClick={async () => { if (!await confirmDialog(`Ta bort ${need.code} från longlisten? Det tas även bort från projekt där det valts.`)) return; await api.del(`/api/needs/${need.id}`); onSaved(); onClose(); }}>Ta bort</button> : <span />}
          <div className="btn-row"><button type="button" className="btn ghost" onClick={onClose}>Avbryt</button><button className="btn primary">Spara</button></div>
        </div>
      </form>
    </Modal>
  );
}

function ReqLib({ reqs, needs, reload }: { reqs: MasterRequirement[]; needs: Need[]; reload: () => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [editing, setEditing] = useState<MasterRequirement | "new" | null>(null);
  const usage = useMemo(() => {
    const m = new Map<number, number>();
    for (const n of needs) for (const r of n.requirement_ids ?? []) m.set(r, (m.get(r) ?? 0) + 1);
    return m;
  }, [needs]);
  const cats = [...groupBy(reqs, (r) => r.category)];
  const list = reqs.filter((r) => (!cat || r.category === cat) && (!q || `${r.code} ${r.title} ${r.description} ${r.subcategory}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="chips" style={{ marginBottom: 16 }}>
        <button className={`chip ${!cat ? "on" : ""}`} onClick={() => setCat(null)}>Alla <span className="count">{reqs.length}</span></button>
        {cats.map(([c, l]) => <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(cat === c ? null : c)}>{c} <span className="count">{l.length}</span></button>)}
      </div>
      <div className="filters">
        <input className="search" placeholder="Sök krav" value={q} onChange={(e) => setQ(e.target.value)} />
        <span style={{ marginLeft: "auto" }} />
        <button className="btn primary" onClick={() => setEditing("new")}>Nytt krav</button>
      </div>
      <table className="list">
        <thead><tr><th style={{ width: 70 }}>ID</th><th>Krav</th><th style={{ width: 120 }}>Standardprio</th><th style={{ width: 90 }}>Behov</th><th style={{ width: 70 }} /></tr></thead>
        <tbody>
          {[...groupBy(list, (r) => `${r.category} › ${r.subcategory}`)].map(([g, rows]) => [
            <tr key={g} className="group"><td colSpan={5}>{g}</td></tr>,
            ...rows.map((r) => (
              <tr key={r.id}>
                <td className="code">{r.code}</td>
                <td><div className="title-cell">{r.title}</div><div className="desc">{r.description}</div></td>
                <td className="small">{prioLabel(r.default_priority)}</td>
                <td className="small muted mono">{usage.get(r.id) ?? 0}</td>
                <td style={{ textAlign: "right" }}><button className="btn ghost small" onClick={() => setEditing(r)}>Ändra</button></td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
      {editing && <ReqEditor req={editing === "new" ? null : editing} categories={cats.map(([c]) => c)} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}

function ReqEditor({ req, categories, onClose, onSaved }: { req: MasterRequirement | null; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ code: req?.code ?? "", category: req?.category ?? "", subcategory: req?.subcategory ?? "", title: req?.title ?? "", description: req?.description ?? "", default_priority: (req?.default_priority ?? "should") as Priority });
  return (
    <Modal title={req ? `Ändra ${req.code}` : "Nytt krav"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (req) await api.put(`/api/requirements/${req.id}`, f);
            else await api.post("/api/requirements", f);
            onSaved();
            onClose();
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        {!req && <label className="field"><span>ID (tomt = automatiskt)</span><input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>}
        <div className="grid-2" style={{ gap: 16 }}>
          <label className="field"><span>Kategori</span><input list="rl-cats" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /><datalist id="rl-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label className="field"><span>Underkategori</span><input value={f.subcategory} onChange={(e) => setF({ ...f, subcategory: e.target.value })} /></label>
        </div>
        <label className="field"><span>Rubrik</span><input required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="field"><span>Kravtext</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div className="field"><span className="small muted" style={{ display: "block", marginBottom: 6 }}>Standardprioritet</span><PrioritySelect value={f.default_priority} onChange={(default_priority) => setF({ ...f, default_priority })} /></div>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          {req ? <button type="button" className="btn danger" onClick={async () => { if (!await confirmDialog(`Ta bort ${req.code} ur biblioteket?`)) return; await api.del(`/api/requirements/${req.id}`); onSaved(); onClose(); }}>Ta bort</button> : <span />}
          <div className="btn-row"><button type="button" className="btn ghost" onClick={onClose}>Avbryt</button><button className="btn primary">Spara</button></div>
        </div>
      </form>
    </Modal>
  );
}

function Import({ reload }: { reload: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<"needs" | "requirements">("needs");
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ created: number; updated: number; skipped: string[] } | null>(null);

  async function send(body: FormData | { text: string }) {
    try {
      const r = await api.post<{ created: number; updated: number; skipped: string[] }>(`/api/import/${kind}`, body);
      setResult(r);
      toast(`${r.created} nya, ${r.updated} uppdaterade`);
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div className="split">
      <div className="stack">
        <div className="chips">
          <button className={`chip ${kind === "needs" ? "on" : ""}`} onClick={() => setKind("needs")}>Behov</button>
          <button className={`chip ${kind === "requirements" ? "on" : ""}`} onClick={() => setKind("requirements")}>Krav</button>
        </div>
        <div className="small">
          <p><strong>Format, en rad per {kind === "needs" ? "behov" : "krav"}.</strong> Kolumner separeras med tabb (klistra från Excel), | eller ;</p>
          {kind === "needs" ? (
            <p className="muted">ID · Kategori · Underkategori · Rubrik · Beskrivning · Kravkoder (valfritt, t.ex. K-001,K-002)</p>
          ) : (
            <p className="muted">ID · Kategori · Underkategori · Rubrik · Kravtext · Prioritet (Must/Should/Nice)</p>
          )}
          <p className="muted">ID kan utelämnas. Rader med befintligt ID uppdateras. Rubrikrad hoppas över automatiskt.</p>
          <p className="muted">Importera kraven först om behoven ska kopplas till kravkoder.</p>
        </div>
      </div>
      <div className="stack">
        <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "needs" ? "B-100\tEkonomi & redovisning\tBokslut\tSnabbare bokslut\tBeskrivning…\tK-001" : "K-100\tFunktionella krav\tEkonomi\tPeriodiseringar\tSystemet ska…\tShould"} style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }} />
        <div className="btn-row">
          <button className="btn primary" disabled={!text.trim()} onClick={() => send({ text })}>Importera text</button>
          <span className="small muted">eller</span>
        </div>
        <DropZone accept=".xlsx" multiple={false} onFiles={(f) => { if (!f[0]) return; const fd = new FormData(); fd.append("file", f[0]); send(fd); }} label={<span className="small">Släpp en Excel-fil (första fliken, samma kolumnordning)</span>} />
        {result && (
          <div className="notice">
            {result.created} nya, {result.updated} uppdaterade.
            {result.skipped.length > 0 && <div className="small" style={{ marginTop: 6 }}>Hoppade över {result.skipped.length} rader utan kategori/rubrik: {result.skipped.slice(0, 3).join("; ")}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

function VendorLib({ vendors, reload }: { vendors: Vendor[]; reload: () => void }) {
  const [show, setShow] = useState<Vendor | null>(null);
  const [edit, setEdit] = useState<Vendor | "new" | null>(null);
  const dims = STANDARD_DIMENSIONS.filter((d) => d.kind === "functional");
  const total = (v: Vendor) => dims.reduce((a, d) => a + (v.scores[d.key] ?? 0), 0);
  return (
    <>
      <div className="filters">
        <span className="small muted">Cavendis point of view per leverantör. Används som indikativ bedömning i alla projekt.</span>
        <span style={{ marginLeft: "auto" }} />
        <button className="btn primary" onClick={() => setEdit("new")}>Ny leverantör</button>
      </div>
      <table className="list matrix">
        <thead>
          <tr>
            <th>Leverantör</th><th>Ursprung</th>
            {dims.map((d) => <th key={d.key} className="dim">{d.name}</th>)}
            <th style={{ textAlign: "right" }}>Summa</th><th>Kostnad</th><th />
          </tr>
        </thead>
        <tbody>
          {[...vendors].sort((a, b) => total(b) - total(a)).map((v) => (
            <tr key={v.id}>
              <td><div className="title-cell">{v.name}</div><div className="small muted">{v.type}</div></td>
              <td className="small">{v.origin}</td>
              {dims.map((d) => <td key={d.key}><Dots value={v.scores[d.key]} /></td>)}
              <td className="total-cell" style={{ fontSize: 22 }}>{total(v)}</td>
              <td className="small">{v.costLevel}{v.indicativePrice && <div className="faint">{v.indicativePrice.testdata ? "Testpris" : "Prislista"}</div>}</td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <button className="btn ghost small" onClick={() => setShow(v)}>Onepager</button>
                <button className="btn ghost small" onClick={() => setEdit(v)}>Ändra</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {show && <VendorOnePager vendor={show} onClose={() => setShow(null)} onEdit={() => { setEdit(show); setShow(null); }} />}
      {edit && (
        <VendorEditor vendor={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={reload} />
      )}
    </>
  );
}
