import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { api, confirmDialog } from "../api";
import { Modal, useToast } from "../components/ui";
import type { AssessmentResponse, Dimension, MasterRequirement, Need, Project, ProjectRequirement, ProjectVendor, RfxResponse, Vendor } from "../../shared/types";
import { areaAverages } from "../../shared/assessment";
import { useNavigate } from "react-router-dom";

export interface ProjectData {
  project: Project;
  library: Need[];
  custom: Need[];
  selected: Set<number>;
  responses: AssessmentResponse[];
  requirements: ProjectRequirement[];
  masterReqs: MasterRequirement[];
  aiConfigured: boolean;
  vendors: Vendor[];
  projectVendors: ProjectVendor[];
  dimensions: Dimension[];
  rfx: RfxResponse[];
}

interface Ctx extends ProjectData {
  reload: (...parts: ("project" | "needs" | "responses" | "requirements")[]) => Promise<void>;
  /** Alla behov som är valda i projektet (bibliotek + egna). */
  selectedNeeds: Need[];
  allNeeds: Need[];
}

const ProjectCtx = createContext<Ctx | null>(null);
export const useProject = () => useContext(ProjectCtx)!;

export async function loadProjectData(id: string): Promise<ProjectData> {
  const [project, library, pn, responses, requirements, masterReqs, meta, vendors, projectVendors, dimensions, rfx] = await Promise.all([
    api.get<Project>(`/api/projects/${id}`),
    api.get<Need[]>("/api/needs"),
    api.get<{ selected: number[]; custom: Need[] }>(`/api/projects/${id}/needs`),
    api.get<AssessmentResponse[]>(`/api/projects/${id}/assessment`),
    api.get<ProjectRequirement[]>(`/api/projects/${id}/requirements`),
    api.get<MasterRequirement[]>("/api/requirements"),
    api.get<{ aiConfigured: boolean }>("/api/meta"),
    api.get<Vendor[]>("/api/vendors"),
    api.get<ProjectVendor[]>(`/api/projects/${id}/vendors`),
    api.get<Dimension[]>(`/api/projects/${id}/dimensions`),
    api.get<RfxResponse[]>(`/api/projects/${id}/rfx-responses`),
  ]);
  return { project, library, custom: pn.custom, selected: new Set(pn.selected), responses, requirements, masterReqs, aiConfigured: meta.aiConfigured, vendors, projectVendors, dimensions, rfx };
}

export function useDerived(d: ProjectData) {
  return useMemo(() => {
    const allNeeds = [...d.library, ...d.custom];
    const selectedNeeds = allNeeds.filter((n) => d.selected.has(n.id));
    return { allNeeds, selectedNeeds };
  }, [d]);
}

export default function ProjectLayout() {
  const { id } = useParams();
  const [data, setData] = useState<ProjectData | null>(null);
  const [editing, setEditing] = useState(false);
  const toast = useToast();
  const loc = useLocation();

  const reload = useCallback(async () => {
    try {
      setData(await loadProjectData(id!));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }, [id, toast]);

  useEffect(() => {
    reload();
  }, [reload]);

  const derived = useDerived(data ?? ({ library: [], custom: [], selected: new Set() } as unknown as ProjectData));
  if (!data) return <div className="page muted">Laddar…</div>;

  const s = data.project.stats!;
  const step1Done = s.needs > 0 && s.responses > 0;
  const step2Done = s.requirements > 0 && s.unmappedNeeds === 0;
  const avg = areaAverages(data.responses.map((r) => r.data)).filter((a) => a.avg != null);
  const overall = avg.length ? avg.reduce((a, b) => a + b.avg!, 0) / avg.length : null;

  const steps = [
    { n: 1, path: "steg-1", label: "Behov & nuläge", meta: `${s.needs} behov · ${s.responses} svar${overall ? ` · mognad ${overall.toFixed(1)}` : ""}`, done: step1Done },
    { n: 2, path: "steg-2", label: "Krav", meta: s.requirements ? `${s.requirements} krav · ${s.must} must` : "Ej påbörjat", done: step2Done },
    {
      n: 3,
      path: "steg-3",
      label: "Leverantörer",
      meta: data.projectVendors.length ? `${data.projectVendors.filter((v) => v.status === "short").length} på shortlist · ${new Set(data.rfx.map((r) => r.vendor_id)).size} svar` : "Ej påbörjat",
      done: data.rfx.length > 0,
    },
    { n: 4, path: "steg-4", label: "Rapport & analys", meta: data.rfx.length ? "Underlag klart" : data.projectVendors.length ? "Indikativt underlag" : "Ej påbörjat", done: false },
  ];

  return (
    <ProjectCtx.Provider value={{ ...data, ...derived, reload }}>
      <section className="hero">
        <div className="hero-inner">
          <div className="between">
            <div className="crumb"><Link to="/">Projekt</Link> / {data.project.customer}</div>
            <div className="btn-row">
              <button className="btn small sea" onClick={() => setEditing(true)}>Projektinfo</button>
              <Link className="btn small" to={`/projekt/${id}/presentation`}>Presentation</Link>
            </div>
          </div>
          <NavLink to={`/projekt/${id}`} end style={{ color: "inherit", textDecoration: "none" }}>
            <h1>{data.project.customer}</h1>
          </NavLink>
          <div className="sub">{data.project.name}</div>
          <nav className="process" aria-label="Processteg">
            {steps.map((st) => {
              const active = loc.pathname.includes(`/${st.path}`);
              return (
                <Link key={st.n} to={`/projekt/${id}/${st.path}`} className={`step ${active ? "active" : ""} ${st.done ? "done" : ""}`}>
                  <span className="dot">{st.done && !active ? "✓" : st.n}</span>
                  <span className="label">{st.label}</span>
                  <span className="meta">{st.meta}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </section>
      <div className="page" style={{ paddingTop: 40 }}>
        <Outlet />
      </div>
      {editing && <EditProject project={data.project} onClose={() => setEditing(false)} onSaved={reload} />}
    </ProjectCtx.Provider>
  );
}

function EditProject({ project, onClose, onSaved }: { project: Project; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: project.name, customer: project.customer, description: project.description, status: project.status });
  const toast = useToast();
  const nav = useNavigate();
  return (
    <Modal title="Projektinfo" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api.put(`/api/projects/${project.id}`, f).catch((err) => toast(err.message, "error"));
          onSaved();
          onClose();
        }}
      >
        <label className="field"><span>Kund</span><input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} /></label>
        <label className="field"><span>Projektnamn</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="field"><span>Beskrivning</span><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <label className="field">
          <span>Status</span>
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {["Pågående", "Pausat", "Avslutat"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              if (!await confirmDialog(`Ta bort projektet ${project.customer} och all dess data?`)) return;
              await api.del(`/api/projects/${project.id}`);
              nav("/");
            }}
          >
            Ta bort projekt
          </button>
          <div className="btn-row">
            <button type="button" className="btn ghost" onClick={onClose}>Avbryt</button>
            <button className="btn primary">Spara</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
