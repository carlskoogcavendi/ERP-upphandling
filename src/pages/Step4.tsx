import { useMemo, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { api } from "../api";
import { useProject } from "./ProjectLayout";
import { useResults } from "./Step3";
import { Spec, useToast, type SpecDef } from "../components/ui";
import { CostFitScatter, SERIES, SensitivityLines, StackedRanking } from "../components/charts";
import { contributions, effectiveWeights, type Mode, type VendorResult } from "../../shared/scoring";
import { fmtTkr, type Scenario } from "../../shared/costModel";
import { areaAverages } from "../../shared/assessment";
import type { Dimension } from "../../shared/types";

export interface AnalysisParams {
  mode: Mode;
  priceSensitivity: number;
  weights: Record<number, number>;
  scenario: Scenario;
  excludeMustFails: boolean;
}

const SENS_XS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3];

/** Funktionell passform: totalpoäng utan kostnadsdimensionen. */
export function fitScore(r: VendorResult, dims: Dimension[], weights: Record<number, number>) {
  let n = 0, d = 0;
  for (const dim of dims) {
    if (dim.kind === "cost") continue;
    const s = r.dims[dim.id]?.score;
    if (s == null) continue;
    n += weights[dim.id] * (s / 5);
    d += weights[dim.id];
  }
  return d ? (100 * n) / d : 0;
}

/** Hur ofta vinnaren behåller förstaplatsen när priskänsligheten varierar 0-3. */
export function robustness(series: { label: string; ys: number[] }[], winner: string) {
  let wins = 0;
  SENS_XS.forEach((_, i) => {
    const top = [...series].sort((a, b) => b.ys[i] - a.ys[i])[0];
    if (top?.label === winner) wins++;
  });
  return wins / SENS_XS.length;
}

export default function Step4() {
  const { tab = "analys" } = useParams();
  const p = useProject();
  const base = `/projekt/${p.project.id}/steg-4`;
  return (
    <>
      <div className="tabs">
        <NavLink to={base} end className={tab === "analys" ? "active" : ""}>Analys</NavLink>
        <NavLink to={`${base}/checklista`}>Checklista</NavLink>
        <span className="spacer" />
        <div className="tab-actions">
          <Link className="btn small primary" to={`/projekt/${p.project.id}/presentation/rapport`}>Generera slutrapport</Link>
        </div>
      </div>
      {tab === "analys" ? <Analysis /> : <Step4Spec />}
    </>
  );
}

function Analysis() {
  const p = useProject();
  const toast = useToast();
  const hasFinal = p.rfx.length > 0;
  const [params, setParams] = useState<AnalysisParams>(() => ({
    mode: hasFinal ? "final" : "indicative",
    priceSensitivity: 1,
    weights: Object.fromEntries(p.dimensions.map((d) => [d.id, d.weight])),
    scenario: { userChange: 0, transactionChange: 0, years: 5 },
    excludeMustFails: false,
  }));
  const [ai, setAi] = useState<{ summary: string; recommendation: string; risks: string[]; next_steps: string[] } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  const all = useResults(params.mode, { scenario: params.scenario, priceSensitivity: params.priceSensitivity, weights: params.weights });
  const results = all.filter((r) => (params.mode === "final" ? r.response || !hasFinal : true)).filter((r) => !(params.excludeMustFails && r.mustFails.length));
  const eff = effectiveWeights(p.dimensions, params.priceSensitivity, params.weights);
  const colorOf = useMemo(() => {
    const ids = p.projectVendors.map((x) => x.vendor_id);
    return (vid: number) => SERIES[Math.max(0, ids.indexOf(vid)) % SERIES.length];
  }, [p.projectVendors]);

  // Känslighetskurva: poäng per leverantör när priskänsligheten varierar
  const sensInputs = useResults(params.mode, { scenario: params.scenario, weights: params.weights, priceSensitivity: 0 });
  const sensitivity = useMemo(() => {
    const ids = results.map((r) => r.vendor.id);
    return ids.map((vid) => {
      const r = sensInputs.find((x) => x.vendor.id === vid)!;
      const ys = SENS_XS.map((k) => {
        const w = effectiveWeights(p.dimensions, k, params.weights);
        let n = 0, d = 0;
        for (const dim of p.dimensions) {
          const s = r?.dims[dim.id]?.score;
          if (s == null) continue;
          n += w[dim.id] * (s / 5);
          d += w[dim.id];
        }
        return d ? (100 * n) / d : 0;
      });
      return { label: r?.vendor.name ?? "", color: colorOf(vid), ys };
    });
  }, [results, sensInputs, p.dimensions, params.weights, colorOf]);

  const winner = results[0];
  const second = results[1];
  const robust = winner ? robustness(sensitivity, winner.vendor.name) : 0;
  const dimsSeries = p.dimensions.map((d, i) => ({ label: d.name, color: SERIES[i % SERIES.length] }));
  const weightsChanged = p.dimensions.some((d) => params.weights[d.id] !== d.weight);

  async function writeRecommendation() {
    setAiBusy(true);
    try {
      const areas = areaAverages(p.responses.map((r) => r.data)).filter((a) => a.avg != null);
      const context = [
        `Kund: ${p.project.customer}. ${p.project.description}`,
        `Nuläge (mognad 1-5): ${areas.map((a) => `${a.name} ${a.avg!.toFixed(1)}`).join(", ")}`,
        `Krav: ${p.requirements.length} st, varav ${p.requirements.filter((r) => r.priority === "must").length} must have.`,
        `Bedömning (${params.mode === "final" ? "slutlig, från RFI/RFP-svar" : "indikativ, från Cavendis POV"}), priskänslighet ${params.priceSensitivity}, avtalsperiod ${params.scenario.years} år:`,
        ...results.map((r, i) => `${i + 1}. ${r.vendor.name}: totalt ${r.total.toFixed(0)}, passform ${fitScore(r, p.dimensions, eff).toFixed(0)}, kostnad ${r.cost ? fmtTkr(r.cost.total) : r.vendor.costLevel}, must ej uppfyllda ${r.mustFails.length}. Per dimension: ${p.dimensions.map((d) => `${d.name} ${r.dims[d.id]?.score?.toFixed(1) ?? "-"}`).join(", ")}. Styrkor: ${r.vendor.strengths.slice(0, 2).join("; ")}. Svagheter: ${r.vendor.weaknesses.slice(0, 2).join("; ")}.`),
        winner ? `${winner.vendor.name} leder i ${Math.round(robust * 100)} % av intervallet för priskänslighet 0-3.` : "",
      ].join("\n");
      setAi(await api.post(`/api/projects/${p.project.id}/ai/report`, { context }));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAiBusy(false);
    }
  }

  if (!p.projectVendors.length) return <div className="empty card tint"><h3>Inget underlag ännu</h3><p>Välj leverantörer och gör en bedömning i steg 3.</p></div>;

  return (
    <div className="analysis">
      {/* ---------------- Parametrar */}
      <aside className="panel stack">
        <div>
          <h3 style={{ marginBottom: 10 }}>Parametrar</h3>
          <div className="seg">
            <button className={params.mode === "indicative" ? "on" : ""} onClick={() => setParams({ ...params, mode: "indicative" })}>Indikativ</button>
            <button className={params.mode === "final" ? "on" : ""} disabled={!hasFinal} onClick={() => setParams({ ...params, mode: "final" })}>Slutlig</button>
          </div>
          {!hasFinal && <p className="small faint" style={{ marginTop: 6 }}>Slutlig kräver inlästa RFI/RFP-svar.</p>}
        </div>
        <div>
          <div className="between small"><strong>Priskänslighet</strong><span className="mono">{params.priceSensitivity.toFixed(2).replace(".", ",")}x</span></div>
          <input type="range" min={0} max={3} step={0.25} value={params.priceSensitivity} onChange={(e) => setParams({ ...params, priceSensitivity: Number(e.target.value) })} style={{ width: "100%", accentColor: "var(--petrol)", padding: 0, border: 0 }} aria-label="Priskänslighet" />
          <p className="small faint">0 = endast funktion, 1 = modellens vikt, 3 = kostnaden väger tre gånger så mycket.</p>
        </div>
        <div>
          <strong className="small">Vikter</strong>
          {p.dimensions.map((d) => (
            <div key={d.id} style={{ marginTop: 6 }}>
              <div className="between small"><span>{d.name}</span><span className="mono">{params.weights[d.id]} %</span></div>
              <input type="range" min={0} max={50} step={5} value={params.weights[d.id] ?? 0} onChange={(e) => setParams({ ...params, weights: { ...params.weights, [d.id]: Number(e.target.value) } })} style={{ width: "100%", accentColor: "var(--petrol)", padding: 0, border: 0 }} aria-label={`Vikt ${d.name}`} />
            </div>
          ))}
          {weightsChanged && (
            <div className="btn-row" style={{ marginTop: 8 }}>
              <button className="btn small" onClick={() => setParams({ ...params, weights: Object.fromEntries(p.dimensions.map((d) => [d.id, d.weight])) })}>Återställ</button>
              <button className="btn small primary" onClick={async () => { await api.post(`/api/projects/${p.project.id}/dimensions/weights`, { weights: params.weights }); toast("Vikterna är sparade i bedömningsmodellen"); p.reload(); }}>Spara i modellen</button>
            </div>
          )}
        </div>
        <div>
          <strong className="small">Volymer och avtal</strong>
          <label className="field small" style={{ marginTop: 6 }}><span>Användare</span>
            <select value={params.scenario.userChange} onChange={(e) => setParams({ ...params, scenario: { ...params.scenario, userChange: Number(e.target.value) } })}>{[-0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.5, 1].map((x) => <option key={x} value={x}>{x > 0 ? "+" : ""}{Math.round(x * 100)} %</option>)}</select>
          </label>
          <label className="field small"><span>Transaktioner</span>
            <select value={params.scenario.transactionChange} onChange={(e) => setParams({ ...params, scenario: { ...params.scenario, transactionChange: Number(e.target.value) } })}>{[-0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.5, 1].map((x) => <option key={x} value={x}>{x > 0 ? "+" : ""}{Math.round(x * 100)} %</option>)}</select>
          </label>
          <label className="field small"><span>Avtalsperiod</span>
            <select value={params.scenario.years} onChange={(e) => setParams({ ...params, scenario: { ...params.scenario, years: Number(e.target.value) } })}>{[3, 5, 7, 10].map((x) => <option key={x} value={x}>{x} år</option>)}</select>
          </label>
        </div>
        <label className="row small"><input type="checkbox" checked={params.excludeMustFails} onChange={(e) => setParams({ ...params, excludeMustFails: e.target.checked })} /> Uteslut leverantörer med ej uppfyllda must-krav</label>
      </aside>

      {/* ---------------- Resultat */}
      <div style={{ minWidth: 0 }}>
        {winner && (
          <div className="card dark section" style={{ marginBottom: 40 }}>
            <div className="small" style={{ color: "var(--sea)" }}>Rekommendation utifrån valda parametrar</div>
            <h2 style={{ color: "#fff", margin: "6px 0 12px" }}>{winner.vendor.name}</h2>
            <div className="grid-4" style={{ gap: 24 }}>
              <div className="stat"><div className="num">{winner.total.toFixed(0)}</div><div className="lbl">totalpoäng av 100</div></div>
              <div className="stat"><div className="num">{second ? `+${(winner.total - second.total).toFixed(0)}` : "-"}</div><div className="lbl">före {second?.vendor.name ?? "tvåan"}</div></div>
              <div className="stat"><div className="num">{Math.round(robust * 100)} %</div><div className="lbl">av priskänslighetsintervallet leder {winner.vendor.name}</div></div>
              <div className="stat"><div className="num">{winner.cost ? fmtTkr(winner.cost.total).replace(" tkr", "") : "-"}</div><div className="lbl">{winner.cost ? `tkr total kostnad ${params.scenario.years} år` : `kostnadsnivå ${winner.vendor.costLevel}`}</div></div>
            </div>
            <p style={{ marginTop: 20, marginBottom: 0 }}>
              {robust >= 0.8 ? "Robust: valet påverkas lite av hur mycket kostnaden väger." : robust >= 0.5 ? "Ganska robust, men ett tydligt högre fokus på kostnad kan ändra ordningen." : "Känsligt: ordningen beror på hur mycket kostnaden väger. Stäm av priskänsligheten med kunden."}
              {winner.mustFails.length > 0 && ` Observera att ${winner.mustFails.length} must-krav inte är uppfyllda.`}
              {params.mode === "indicative" && " Bedömningen är indikativ och bygger på Cavendis POV."}
            </p>
          </div>
        )}

        <div className="section">
          <h3 style={{ marginBottom: 12 }}>Rangordning</h3>
          <StackedRanking
            series={dimsSeries}
            rows={results.map((r) => ({
              label: r.vendor.name,
              sub: r.cost ? `${fmtTkr(r.cost.total)} på ${params.scenario.years} år` : `Kostnadsnivå ${r.vendor.costLevel}`,
              total: r.total,
              parts: contributions(r, p.dimensions, eff).map((c) => c.value),
              flag: r.mustFails.length ? `${r.mustFails.length} must-krav ej uppfyllda` : undefined,
            }))}
          />
        </div>

        <div className="grid-2 section">
          <div>
            <h3 style={{ marginBottom: 4 }}>Kostnad mot passform</h3>
            <p className="small muted">Uppe till vänster är bäst: hög passform till låg kostnad.</p>
            <CostFitScatter years={params.scenario.years} points={results.map((r) => ({ label: r.vendor.name, cost: r.cost?.total ?? null, fit: fitScore(r, p.dimensions, eff), color: colorOf(r.vendor.id) }))} />
          </div>
          <div>
            <h3 style={{ marginBottom: 4 }}>Känslighet för pris</h3>
            <p className="small muted">Totalpoäng när kostnadens vikt varierar. Där linjerna korsas byter leverantörerna plats.</p>
            <SensitivityLines xs={SENS_XS} series={sensitivity} current={params.priceSensitivity} />
          </div>
        </div>

        <div className="section">
          <h3 style={{ marginBottom: 12 }}>Jämförelse</h3>
          <div className="scroll-x">
          <table className="list small">
            <thead>
              <tr>
                <th>Leverantör</th>
                {p.dimensions.map((d) => <th key={d.id} style={{ textAlign: "right" }}>{d.name}</th>)}
                <th style={{ textAlign: "right" }}>Must uppfyllda</th>
                <th style={{ textAlign: "right" }}>Summa</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.vendor.id}>
                  <td className="title-cell">{r.vendor.name}</td>
                  {p.dimensions.map((d) => <td key={d.id} className="mono" style={{ textAlign: "right" }}>{r.dims[d.id]?.score != null ? r.dims[d.id].score!.toFixed(1).replace(".", ",") : "-"}</td>)}
                  <td className="mono" style={{ textAlign: "right" }}>{r.coverage.must.total ? `${Math.round((100 * r.coverage.must.met) / r.coverage.must.total)} %` : "-"}</td>
                  <td className="mono" style={{ textAlign: "right", fontWeight: 700 }}>{r.total.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <p className="small faint">Poäng 0-5 per dimension. Kravtäckning visas när RFI/RFP-svar finns.</p>
        </div>

        <div className="section">
          <div className="section-head">
            <div>
              <h3>Skriftlig rekommendation</h3>
              <p className="small muted" style={{ margin: "6px 0 0" }}>AI skriver ett utkast utifrån analysen ovan. Granska innan det går till kund.</p>
            </div>
            {p.aiConfigured ? <button className="btn primary small" onClick={writeRecommendation} disabled={aiBusy}>{aiBusy ? "Skriver…" : ai ? "Skriv om" : "Skriv utkast"}</button> : <span className="small muted">AI är inte aktiverat.</span>}
          </div>
          {ai && (
            <div className="card">
              <p>{ai.summary}</p>
              <p><strong>Rekommendation:</strong> {ai.recommendation}</p>
              <div className="grid-2">
                <div><strong className="small">Risker</strong><ul className="small">{ai.risks.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                <div><strong className="small">Nästa steg</strong><ul className="small">{ai.next_steps.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Step4Spec() {
  const p = useProject();
  const spec: SpecDef = {
    purpose: "Väga samman all information till en helhetsbedömning av vilken lösning som passar kunden bäst, och visa hur robust valet är.",
    inputs: ["Nuläge och behov (steg 1)", "Krav och prioriteter (steg 2)", "Indikativ och slutlig bedömning, prisbild (steg 3)"],
    activities: ["Pröva priskänslighet, vikter, volymer och avtalsperiod", "Identifiera vinnare och hur känsligt valet är", "Ta fram skriftlig rekommendation", "Generera slutrapport till kund"],
    outputs: ["Rekommendation med motivering och risker", "Slutrapport (presentation)"],
    checks: [
      { label: "Slutlig bedömning finns (RFI/RFP-svar inlästa)", ok: p.rfx.length > 0 },
      { label: "Minst två leverantörer med prisbild", ok: new Set(p.rfx.map((r) => r.vendor_id)).size >= 2 },
    ],
  };
  return <Spec spec={spec} />;
}
