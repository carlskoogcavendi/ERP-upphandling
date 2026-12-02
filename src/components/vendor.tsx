import { useState } from "react";
import { api, confirmDialog } from "../api";
import { Modal, useToast } from "./ui";
import { COST_LEVELS, STANDARD_DIMENSIONS } from "../../shared/vendors-seed";
import { COST_DRIVERS, IMPLEMENTATION_PHASES, type PriceSheet } from "../../shared/costModel";
import type { Vendor } from "../../shared/types";

/** Fem prickar som i Cavendis onepagers. Decimalvärden visas avrundade, med siffran bredvid. */
export function Dots({ value, onSet, showNumber, title }: { value: number | null | undefined; onSet?: (v: number | null) => void; showNumber?: boolean; title?: string }) {
  const v = value ?? 0;
  return (
    <span className="dots" title={title ?? (value != null ? `${value.toFixed(1).replace(".", ",")} av 5` : "Ej bedömd")}>
      {[1, 2, 3, 4, 5].map((i) => {
        const on = v >= i - 0.25;
        return onSet ? (
          <button key={i} type="button" className={`dot ${on ? "on" : ""}`} aria-label={`Sätt ${i}`} onClick={() => onSet(value === i ? null : i)} />
        ) : (
          <span key={i} className={`dot ${on ? "on" : ""}`} />
        );
      })}
      {showNumber && <span className="dots-num">{value != null ? value.toFixed(1).replace(".", ",") : "-"}</span>}
    </span>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone?: "good" | "bad" }) {
  return (
    <div className={`op-card ${tone ?? ""}`}>
      <div className="op-head">{title}</div>
      {items.length ? <ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="faint small">Ej angivet</p>}
    </div>
  );
}

/** Onepager i Cavendis upplägg. */
export function VendorOnePager({ vendor, onClose, onEdit }: { vendor: Vendor; onClose: () => void; onEdit?: () => void }) {
  return (
    <Modal title={vendor.name} onClose={onClose} wide>
      <div className="chips" style={{ marginTop: -12, marginBottom: 24 }}>
        {[vendor.country, vendor.owner && `Ägare: ${vendor.owner}`, vendor.type].filter(Boolean).map((t) => <span key={t} className="tag">{t}</span>)}
      </div>
      <div className="onepager">
        <div className="stack">
          <List title="Om leverantören" items={vendor.about} />
          <div className="op-card">
            <div className="op-head">Cavendis bedömning</div>
            {STANDARD_DIMENSIONS.filter((d) => d.kind === "functional").map((d) => (
              <div key={d.key} className="between small" style={{ padding: "4px 0" }}>
                <span>{d.name}</span>
                <Dots value={vendor.scores[d.key]} />
              </div>
            ))}
          </div>
        </div>
        <List title="Styrkor" items={vendor.strengths} tone="good" />
        <List title="Svagheter" items={vendor.weaknesses} tone="bad" />
      </div>
      <div className="grid-4" style={{ marginTop: 16, gap: 12 }}>
        <List title="Referenser" items={vendor.references} />
        <div className="op-card">
          <div className="op-head">Kostnad (indikativ)</div>
          <p className="small"><strong>{vendor.costLevel}</strong>{vendor.costNote ? `. ${vendor.costNote}` : ""}</p>
          {vendor.indicativePrice && <p className="small muted">Indikativ prislista finns{vendor.indicativePrice.testdata ? " (testdata)" : ""}: {vendor.indicativePrice.source}</p>}
        </div>
        <List title="Kontakt" items={vendor.contact} />
        <List title="Partners med lokal närvaro" items={vendor.partners} />
      </div>
      <p className="small faint" style={{ marginTop: 16 }}>Preliminär bedömning baserad på publik information och tidigare underlag. Verifieras i RFI och leverantörsdemos. Senast ändrad {vendor.updated_at.slice(0, 10)}{vendor.updated_by ? ` av ${vendor.updated_by}` : ""}.</p>
      <div className="actions">
        {onEdit && <button className="btn" onClick={onEdit}>Redigera</button>}
        <button className="btn primary" onClick={onClose}>Stäng</button>
      </div>
    </Modal>
  );
}

const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

/** Redigering av en leverantör i Cavendis bibliotek. */
export function VendorEditor({ vendor, onClose, onSaved }: { vendor: Vendor | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const v = vendor;
  const [f, setF] = useState({
    name: v?.name ?? "",
    origin: v?.origin ?? "Norden",
    country: v?.country ?? "",
    owner: v?.owner ?? "",
    type: v?.type ?? "",
    costLevel: v?.costLevel ?? "Medel",
    costNote: v?.costNote ?? "",
    about: (v?.about ?? []).join("\n"),
    strengths: (v?.strengths ?? []).join("\n"),
    weaknesses: (v?.weaknesses ?? []).join("\n"),
    references: (v?.references ?? []).join("\n"),
    contact: (v?.contact ?? []).join("\n"),
    partners: (v?.partners ?? []).join("\n"),
  });
  const [scores, setScores] = useState<Record<string, number | null>>({ ...(v?.scores ?? {}) });
  const [price, setPrice] = useState<(PriceSheet & { source: string; testdata?: boolean }) | null>(v?.indicativePrice ?? null);
  const [tab, setTab] = useState<"info" | "pris">("info");
  const field = (k: keyof typeof f, label: string, multi = false) => (
    <label className="field">
      <span>{label}{multi ? " (en per rad)" : ""}</span>
      {multi ? <textarea rows={4} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /> : <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}
    </label>
  );

  async function save() {
    const body = {
      ...f,
      about: lines(f.about), strengths: lines(f.strengths), weaknesses: lines(f.weaknesses), references: lines(f.references), contact: lines(f.contact), partners: lines(f.partners),
      scores, indicativePrice: price,
    };
    try {
      if (v) await api.put(`/api/vendors/${v.id}`, body);
      else await api.post("/api/vendors", body);
      onSaved();
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const setP = (id: string, val: string) => setPrice({ ...(price ?? { source: "Indikativ prisbild", prices: {}, implementation: [] }), prices: { ...(price?.prices ?? {}), [id]: val === "" ? null : Number(val) } });
  const impl = price?.implementation ?? [];
  const setImpl = (rows: PriceSheet["implementation"]) => setPrice({ ...(price ?? { source: "Indikativ prisbild", prices: {}, implementation: [] }), implementation: rows });

  return (
    <Modal title={v ? `Redigera ${v.name}` : "Ny leverantör"} onClose={onClose} wide>
      <div className="tabs" style={{ marginBottom: 24 }}>
        <button className={`tab ${tab === "info" ? "active" : ""}`} onClick={() => setTab("info")}>Onepager</button>
        <button className={`tab ${tab === "pris" ? "active" : ""}`} onClick={() => setTab("pris")}>Indikativ prisbild</button>
      </div>
      {tab === "info" && (
        <>
          <div className="grid-3" style={{ gap: 16 }}>
            {field("name", "Namn")}
            <label className="field"><span>Ursprung</span>
              <select value={f.origin} onChange={(e) => setF({ ...f, origin: e.target.value })}>{["Norden", "Europa", "USA", "Övrigt"].map((o) => <option key={o}>{o}</option>)}</select>
            </label>
            {field("country", "Land")}
            {field("owner", "Ägare")}
            {field("type", "Typ av lösning")}
            <label className="field"><span>Kostnadsnivå (indikativ)</span>
              <select value={f.costLevel} onChange={(e) => setF({ ...f, costLevel: e.target.value })}>{COST_LEVELS.map((o) => <option key={o}>{o}</option>)}</select>
            </label>
          </div>
          {field("costNote", "Kommentar om kostnad")}
          <div className="field">
            <span className="small muted" style={{ display: "block", marginBottom: 6 }}>Cavendis bedömning (1-5). Klicka på en prick för att sätta, klicka igen för att rensa.</span>
            {STANDARD_DIMENSIONS.filter((d) => d.kind === "functional").map((d) => (
              <div key={d.key} className="between small" style={{ padding: "4px 0", maxWidth: 520 }}>
                <span>{d.name}</span>
                <Dots value={scores[d.key] ?? null} onSet={(x) => setScores({ ...scores, [d.key]: x })} />
              </div>
            ))}
          </div>
          <div className="grid-2" style={{ gap: 16 }}>
            {field("about", "Om leverantören", true)}
            {field("references", "Referenser", true)}
            {field("strengths", "Styrkor", true)}
            {field("weaknesses", "Svagheter", true)}
            {field("contact", "Kontakt", true)}
            {field("partners", "Partners med lokal närvaro", true)}
          </div>
        </>
      )}
      {tab === "pris" && (
        <>
          <p className="small muted">Pris per kostnadsdrivare från tidigare offerter eller prislistor. Används i den indikativa bedömningen tills leverantören svarat på RFI/RFP.</p>
          <div className="grid-2" style={{ gap: 16 }}>
            <label className="field"><span>Källa</span><input value={price?.source ?? ""} placeholder="T.ex. offert till annan kund 2026" onChange={(e) => setPrice({ ...(price ?? { prices: {}, implementation: [] }), source: e.target.value })} /></label>
            <label className="row small" style={{ marginTop: 22 }}><input type="checkbox" checked={!!price?.testdata} onChange={(e) => price && setPrice({ ...price, testdata: e.target.checked })} /> Markera som testdata</label>
          </div>
          <table className="list small">
            <thead><tr><th>Kostnadsdrivare</th><th>Prisenhet</th><th style={{ width: 160 }}>Pris (SEK)</th></tr></thead>
            <tbody>
              {COST_DRIVERS.map((d) => (
                <tr key={d.id}>
                  <td>{d.name}</td>
                  <td className="muted">{d.unit}</td>
                  <td style={{ padding: "4px 12px" }}><input type="number" step="any" value={price?.prices[d.id] ?? ""} onChange={(e) => setP(d.id, e.target.value)} style={{ textAlign: "right", padding: "4px 8px" }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 style={{ margin: "24px 0 8px" }}>Implementation</h3>
          <table className="list small">
            <thead><tr><th>Fas</th><th style={{ width: 120 }}>Timmar</th><th style={{ width: 120 }}>Timpris</th><th style={{ width: 40 }} /></tr></thead>
            <tbody>
              {impl.map((r, i) => (
                <tr key={i}>
                  <td style={{ padding: "4px 12px" }}><input list="phases" value={r.phase} onChange={(e) => setImpl(impl.map((x, j) => (j === i ? { ...x, phase: e.target.value } : x)))} /></td>
                  <td style={{ padding: "4px 12px" }}><input type="number" value={r.hours ?? ""} onChange={(e) => setImpl(impl.map((x, j) => (j === i ? { ...x, hours: e.target.value === "" ? null : Number(e.target.value) } : x)))} /></td>
                  <td style={{ padding: "4px 12px" }}><input type="number" value={r.rate ?? ""} onChange={(e) => setImpl(impl.map((x, j) => (j === i ? { ...x, rate: e.target.value === "" ? null : Number(e.target.value) } : x)))} /></td>
                  <td><button className="btn ghost small" onClick={() => setImpl(impl.filter((_, j) => j !== i))} aria-label="Ta bort rad">x</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <datalist id="phases">{IMPLEMENTATION_PHASES.map((p) => <option key={p} value={p} />)}</datalist>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => setImpl([...impl, { phase: "", hours: null, rate: null }])}>Lägg till fas</button>
            {price && <button className="btn danger small" onClick={() => setPrice(null)}>Ta bort prisbild</button>}
          </div>
        </>
      )}
      <div className="actions" style={{ justifyContent: "space-between" }}>
        {v ? (
          <button className="btn danger" onClick={async () => {
            if (!(await confirmDialog(`Ta bort ${v.name} ur biblioteket? Leverantören tas även bort från projekt där den valts.`))) return;
            await api.del(`/api/vendors/${v.id}`).catch((e) => toast(e.message, "error"));
            onSaved();
            onClose();
          }}>Ta bort</button>
        ) : <span />}
        <div className="btn-row">
          <button className="btn ghost" onClick={onClose}>Avbryt</button>
          <button className="btn primary" onClick={save} disabled={!f.name.trim()}>Spara</button>
        </div>
      </div>
    </Modal>
  );
}
