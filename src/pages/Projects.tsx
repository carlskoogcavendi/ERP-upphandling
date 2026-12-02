import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { Modal, fmtDate, useToast } from "../components/ui";
import type { Project } from "../../shared/types";

export default function Projects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const toast = useToast();
  const nav = useNavigate();

  useEffect(() => {
    api.get<Project[]>("/api/projects").then(setProjects).catch((e) => toast(e.message, "error"));
  }, [toast]);

  const list = (projects ?? []).filter((p) => `${p.name} ${p.customer}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page">
      <div className="split section">
        <h1>Upphandling<br />av affärssystem.</h1>
        <div>
          <p style={{ fontSize: 17 }}>
            Från behov och nuläge till krav, leverantörsmatchning och rapport. Varje projekt följer samma process, och det du gör i
            ett steg blir underlaget i nästa.
          </p>
          <div className="btn-row" style={{ marginTop: 24 }}>
            <button className="btn primary" onClick={() => setCreating(true)}>Nytt projekt</button>
            <Link className="btn" to="/bibliotek">Behovs- & kravbibliotek</Link>
          </div>
        </div>
      </div>

      <div className="section-head">
        <h2>Projekt</h2>
        <input className="search" placeholder="Sök projekt eller kund" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {projects && list.length === 0 && (
        <div className="empty card tint">
          <h3>Inga projekt</h3>
          <p>Skapa ett projekt för att komma igång.</p>
        </div>
      )}

      <div className="grid-3">
        {list.map((p) => {
          const s = p.stats!;
          const step = s.requirements > 0 ? 2 : 1;
          return (
            <Link key={p.id} to={`/projekt/${p.id}`} className="card link">
              <div className="small muted">{p.customer}</div>
              <h3 style={{ margin: "6px 0 20px" }}>{p.name}</h3>
              <div className="row" style={{ gap: 28, marginBottom: 20 }}>
                <Mini n={s.needs} l="behov" />
                <Mini n={s.responses} l="nulägessvar" />
                <Mini n={s.requirements} l="krav" />
              </div>
              <div className="between small">
                <span className="tag">Steg {step} av 4</span>
                <span className="faint">
                  {fmtDate(p.updated_at)}
                  {p.updated_by ? ` · ${p.updated_by}` : ""}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {creating && (
        <NewProject
          onClose={() => setCreating(false)}
          onCreated={(p) => nav(`/projekt/${p.id}/steg-1/behov`)}
        />
      )}
    </div>
  );
}

function Mini({ n, l }: { n: number; l: string }) {
  return (
    <div>
      <div className="display" style={{ fontSize: 32, color: "var(--petrol)", lineHeight: 1 }}>{n}</div>
      <div className="small muted">{l}</div>
    </div>
  );
}

function NewProject({ onClose, onCreated }: { onClose: () => void; onCreated: (p: Project) => void }) {
  const [f, setF] = useState({ name: "ERP-upphandling", customer: "", description: "" });
  const toast = useToast();
  return (
    <Modal title="Nytt projekt" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            onCreated(await api.post<Project>("/api/projects", f));
          } catch (err) {
            toast((err as Error).message, "error");
          }
        }}
      >
        <label className="field"><span>Kund</span><input autoFocus required value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} /></label>
        <label className="field"><span>Projektnamn</span><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field">
          <span>Kort beskrivning (bransch, storlek, nuvarande system)</span>
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </label>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Avbryt</button>
          <button className="btn primary" type="submit">Skapa projekt</button>
        </div>
      </form>
    </Modal>
  );
}
