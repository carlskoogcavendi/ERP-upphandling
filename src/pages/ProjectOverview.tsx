import { Link } from "react-router-dom";
import { useProject } from "./ProjectLayout";
import { areaAverages } from "../../shared/assessment";
import { useResults } from "./Step3";

export default function ProjectOverview() {
  const p = useProject();
  const s = p.project.stats!;
  const areas = areaAverages(p.responses.map((r) => r.data)).filter((a) => a.avg != null);
  const overall = areas.length ? areas.reduce((a, b) => a + b.avg!, 0) / areas.length : null;
  const id = p.project.id;
  const final = useResults("final").filter((r) => r.response);
  const indicative = useResults("indicative");
  const leader = (final.length ? final : indicative)[0];
  const next =
    s.needs === 0
      ? { text: "Välj relevanta behov ur longlisten", to: `steg-1/behov` }
      : s.responses === 0
        ? { text: "Skicka ut självskattningen och läs in svaren", to: `steg-1/nulage` }
        : s.requirements === 0
          ? { text: "Generera krav från valda behov", to: `steg-2/krav` }
          : s.unmappedNeeds > 0
            ? { text: `${s.unmappedNeeds} behov saknar krav, komplettera kopplingen`, to: `steg-2/mappning` }
            : !p.projectVendors.length
              ? { text: "Välj leverantörer och gör en indikativ bedömning", to: `steg-3/leverantorer` }
              : !p.rfx.length
                ? { text: "Skicka RFI/RFP och läs in leverantörernas svar", to: `steg-3/svar` }
                : { text: "Analysera och ta fram slutrapport", to: `steg-4` };

  return (
    <>
      <div className="split section">
        <div>
          <h2>Processen</h2>
        </div>
        <div>
          <p className="muted">{p.project.description || "Ingen beskrivning."}</p>
          <div className="notice row" style={{ justifyContent: "space-between" }}>
            <span><strong>Nästa steg:</strong> {next.text}</span>
            <Link className="btn small primary" to={`/projekt/${id}/${next.to}`}>Gå dit</Link>
          </div>
        </div>
      </div>

      <div className="flow section">
        <Node n={1} title="Behov & nuläge" to={`/projekt/${id}/steg-1`}>
          <div className="big">{s.needs}</div>
          <div className="small muted">valda behov</div>
          <div className="big" style={{ marginTop: 16 }}>{overall ? overall.toFixed(1).replace(".", ",") : "-"}</div>
          <div className="small muted">snittmognad · {s.responses} svar</div>
        </Node>
        <Node n={2} title="Krav" to={`/projekt/${id}/steg-2`}>
          <div className="big">{s.requirements}</div>
          <div className="small muted">krav · {s.must} must have</div>
          <div className="big" style={{ marginTop: 16 }}>{s.needs ? Math.round(((s.needs - s.unmappedNeeds) / s.needs) * 100) : 0}%</div>
          <div className="small muted">av behoven täcks av krav</div>
        </Node>
        <Node n={3} title="Leverantörer" to={`/projekt/${id}/steg-3`}>
          <div className="big">{p.projectVendors.filter((v) => v.status === "short").length}</div>
          <div className="small muted">på shortlist · {p.projectVendors.filter((v) => v.status !== "out").length} bedömda</div>
          <div className="big" style={{ marginTop: 16 }}>{new Set(p.rfx.map((r) => r.vendor_id)).size}</div>
          <div className="small muted">har svarat på RFI/RFP</div>
        </Node>
        <Node n={4} title="Rapport & analys" to={`/projekt/${id}/steg-4`} last>
          {leader ? (
            <>
              <div className="big" style={{ fontSize: 30, lineHeight: 1.1 }}>{leader.vendor.name}</div>
              <div className="small muted">leder med {leader.total.toFixed(0)} poäng ({p.rfx.length ? "slutlig" : "indikativ"})</div>
            </>
          ) : <p className="small muted">Helhetsbedömning, känslighetsanalys och slutrapport.</p>}
        </Node>
      </div>
    </>
  );
}

function Node({ n, title, to, children, muted, last }: { n: number; title: string; to: string; children: React.ReactNode; muted?: boolean; last?: boolean }) {
  return (
    <Link to={to} className="node" style={{ textDecoration: "none", color: "inherit", opacity: muted ? 0.6 : 1 }}>
      {!last && <span className="arrow">→</span>}
      <div className="n">Steg {n}</div>
      <h3>{title}</h3>
      {children}
    </Link>
  );
}
