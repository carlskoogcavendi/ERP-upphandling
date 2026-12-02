import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { loadProjectData, useDerived, type ProjectData } from "./ProjectLayout";
import { MaturityBars, groupBy } from "../components/ui";
import { areaAverages, isManual } from "../../shared/assessment";
import { Dots } from "../components/vendor";
import { SERIES, StackedRanking } from "../components/charts";
import { contributions, effectiveWeights, scoreVendors, type Mode } from "../../shared/scoring";
import { DEFAULT_VOLUMES, fmtTkr } from "../../shared/costModel";

const IMPACT_ORDER: Record<string, number> = { Hög: 0, Medel: 1, Låg: 2 };

export default function Presentation() {
  const { id, kind = "nulage" } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<ProjectData | null>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    loadProjectData(id!).then(setData);
  }, [id]);

  const derived = useDerived(data ?? ({ library: [], custom: [], selected: new Set() } as unknown as ProjectData));
  const back = `/projekt/${id}/${kind === "nulage" ? "steg-1" : kind === "rapport" ? "steg-4" : "steg-3"}`;
  const slides = !data
    ? []
    : kind === "indikativ" || kind === "slutlig"
      ? buildAssessmentSlides(data, kind === "slutlig" ? "final" : "indicative")
      : kind === "rapport"
        ? buildReportSlides(data, derived.selectedNeeds)
        : buildSlides(data, derived.selectedNeeds);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) setI((x) => Math.min(x + 1, slides.length - 1));
      if (["ArrowLeft", "PageUp"].includes(e.key)) setI((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") nav(back);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [slides.length, back, nav]);

  if (!data) return <div className="deck" />;

  return (
    <div className="deck">
      <div className="slide-wrap">
        {slides[i]}
      </div>
      <div className="deck-bar">
        <button className="btn small" onClick={() => nav(back)}>Stäng</button>
        <div className="dots">
          {slides.map((_, k) => <button key={k} className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`Bild ${k + 1}`} />)}
        </div>
        <div className="btn-row">
          <button className="btn small" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>←</button>
          <span className="small mono">{i + 1} / {slides.length}</span>
          <button className="btn small" onClick={() => setI(Math.min(slides.length - 1, i + 1))} disabled={i === slides.length - 1}>→</button>
        </div>
      </div>
    </div>
  );
}

function Slide({ children, dark, kicker, title, foot }: { children?: ReactNode; dark?: boolean; kicker?: string; title?: ReactNode; foot: string }) {
  return (
    <div className={`slide ${dark ? "dark" : ""}`}>
      {kicker && <div className="kicker">{kicker}</div>}
      {title && <h2>{title}</h2>}
      <div className="body">{children}</div>
      <div className="foot">{foot}</div>
      <span className="logo" role="img" aria-label="Cavendi" />
    </div>
  );
}

function buildSlides(d: ProjectData, selectedNeeds: ProjectData["library"]) {
  const foot = `${d.project.customer} · Nuläge & behov`;
  const data = d.responses.map((r) => r.data);
  const areas = areaAverages(data);
  const rated = areas.filter((a) => a.avg != null);
  const overall = rated.length ? rated.reduce((a, b) => a + b.avg!, 0) / rated.length : null;
  const sorted = [...rated].sort((a, b) => b.avg! - a.avg!);
  const manual = data.flatMap((x) => x.manualProcesses.filter(isManual)).sort((a, b) => (b.hoursPerWeek ?? 0) - (a.hoursPerWeek ?? 0));
  const hours = manual.reduce((a, m) => a + (m.hoursPerWeek ?? 0), 0);
  const bottlenecks = data.flatMap((x) => x.bottlenecks).sort((a, b) => (IMPACT_ORDER[a.impact] ?? 3) - (IMPACT_ORDER[b.impact] ?? 3));
  const spread = [...rated].sort((a, b) => b.max! - b.min! - (a.max! - a.min!))[0];
  const byCat = [...groupBy(selectedNeeds, (n) => n.category)].sort((a, b) => b[1].length - a[1].length);
  const fmt = (v: number) => v.toFixed(1).replace(".", ",");
  const today = new Date().toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });

  const slides: ReactNode[] = [
    <Slide key="t" dark foot={today}>
      <div style={{ marginTop: "8%" }}>
        <div className="kicker">{d.project.name}</div>
        <h1 style={{ color: "#fff" }}>{d.project.customer}</h1>
        <h1 style={{ color: "var(--sea)", opacity: 0.8 }}>Nuläge & behov.</h1>
      </div>
      <svg className="wave" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden>
        <path d="M0 12 C 120 2, 200 22, 330 10 S 520 4, 640 12 S 860 16, 1000 9" stroke="#fff" strokeWidth="1.5" fill="none" />
      </svg>
    </Slide>,

    <Slide key="s" kicker="Sammanfattning" title="Läget i korthet" foot={foot}>
      <div className="grid-4" style={{ gap: "2em", marginTop: "1em" }}>
        <Big n={overall ? fmt(overall) : "-"} l="snittmognad av 5" />
        <Big n={String(d.responses.length)} l="respondenter" />
        <Big n={String(Math.round(hours))} l="timmar manuellt arbete per vecka" />
        <Big n={String(selectedNeeds.length)} l="prioriterade behov" />
      </div>
      <div className="grid-2" style={{ gap: "3em", marginTop: "3em" }}>
        <div>
          <div className="kicker">Starkast</div>
          <p style={{ fontSize: "1.3em" }}>{sorted.slice(0, 2).map((a) => a.name).join(" och ") || "-"}</p>
        </div>
        <div>
          <div className="kicker">Störst förbättringspotential</div>
          <p style={{ fontSize: "1.3em" }}>{sorted.slice(-3).reverse().map((a) => a.name).join(", ") || "-"}</p>
        </div>
      </div>
    </Slide>,

    <Slide key="m" kicker="Självskattning" title="Mognadsprofil" foot={foot}>
      {rated.length ? (
        <>
          <MaturityBars data={areas} />
          <p className="lbl" style={{ marginTop: "1.2em" }}>
            Snitt per område på skala från 1 (ad hoc) till 5 (optimerat). Linjen visar spannet mellan respondenter
            {spread && spread.max! - spread.min! >= 1 ? `. Störst skillnad i uppfattning finns inom ${spread.name.toLowerCase()}.` : "."}
          </p>
        </>
      ) : <p className="lbl">Ingen självskattning inläst.</p>}
    </Slide>,

    <Slide key="p" kicker="Manuellt arbete" title={<>{Math.round(hours)} timmar i veckan</>} foot={foot}>
      <ul className="clean" style={{ columns: 1 }}>
        {manual.slice(0, 7).map((m, k) => (
          <li key={k}>
            <span><strong>{m.process}</strong> <span className="lbl">· {[m.area, m.handling, m.frequency].filter(Boolean).join(" · ")}</span></span>
            <span className="mono" style={{ whiteSpace: "nowrap" }}>{m.hoursPerWeek != null ? `${m.hoursPerWeek} h/v` : ""}</span>
          </li>
        ))}
      </ul>
      {manual.length === 0 && <p className="lbl">Inga manuella processer angivna.</p>}
      {manual.length > 7 && <p className="lbl" style={{ marginTop: "0.8em" }}>+ {manual.length - 7} ytterligare</p>}
    </Slide>,

    <Slide key="f" kicker="Flaskhalsar" title="Det som bromsar mest" foot={foot}>
      <ul className="clean">
        {bottlenecks.slice(0, 6).map((b, k) => (
          <li key={k}>
            <span><strong>{b.description}</strong>{b.consequence && <span className="lbl">: {b.consequence}</span>}</span>
            <span className={`tag ${b.impact === "Hög" ? "warn" : ""}`} style={{ alignSelf: "center" }}>{b.impact}</span>
          </li>
        ))}
      </ul>
      {bottlenecks.length === 0 && <p className="lbl">Inga flaskhalsar angivna.</p>}
    </Slide>,

    <Slide key="b" kicker="Behov" title={`${selectedNeeds.length} prioriterade behov`} foot={foot}>
      <div style={{ columns: byCat.length > 4 ? 3 : 2, columnGap: "3em", fontSize: "0.9em" }}>
        {byCat.map(([c, list]) => (
          <div key={c} style={{ breakInside: "avoid", marginBottom: "1.2em" }}>
            <div className="display" style={{ fontSize: "1.3em", color: "var(--petrol)", marginBottom: "0.3em" }}>{c}</div>
            {list.map((n) => <div key={n.id} style={{ padding: "0.15em 0" }}>{n.title}</div>)}
          </div>
        ))}
      </div>
    </Slide>,

    <Slide key="n" dark kicker="Nästa steg" title="Från behov till krav" foot={foot}>
      <div className="grid-4" style={{ gap: "2em", marginTop: "1.5em" }}>
        {[
          ["1", "Behov & nuläge", "Klart, denna presentation"],
          ["2", "Krav", "Behoven översätts till prioriterade krav och RFI/RFP"],
          ["3", "Leverantörer", "Svar utvärderas med viktad bedömningsmodell"],
          ["4", "Rapport", "Rekommendation och beslutsunderlag"],
        ].map(([n, t, s]) => (
          <div key={n} style={{ borderTop: "1px solid rgba(255,255,255,.5)", paddingTop: "1em", opacity: n === "1" ? 0.6 : 1 }}>
            <div className="big-num" style={{ fontSize: "2.4em" }}>{n}</div>
            <div className="display" style={{ fontSize: "1.5em", margin: "0.3em 0" }}>{t}</div>
            <div className="lbl">{s}</div>
          </div>
        ))}
      </div>
    </Slide>,
  ];
  return slides;
}

function Big({ n, l }: { n: string; l: string }) {
  return (
    <div>
      <div className="big-num">{n}</div>
      <div className="lbl">{l}</div>
    </div>
  );
}

// ---------------------------------------------------------------- Bedömning (steg 3)

function results(d: ProjectData, mode: Mode) {
  return scoreVendors({ dims: d.dimensions, vendors: d.vendors, projectVendors: d.projectVendors, requirements: d.requirements, responses: d.rfx, volumes: d.project.volumes ?? DEFAULT_VOLUMES, mode });
}

function assessmentCore(d: ProjectData, mode: Mode, foot: string): ReactNode[] {
  const all = results(d, mode);
  const res = mode === "final" ? all.filter((r) => r.response) : all;
  const w = effectiveWeights(d.dimensions);
  const wsum = d.dimensions.reduce((a, x) => a + x.weight, 0) || 1;
  const test = res.some((r) => r.response?.testdata || (r.costSource === "indikativ" && r.vendor.indicativePrice?.testdata));
  const testNote = test ? " Innehåller testdata." : "";
  const top = res.slice(0, 3);
  return [
    <Slide key="mod" kicker="Bedömningsmodell" title="Så bedöms leverantörerna" foot={foot}>
      <div className="grid-3" style={{ gap: "1.4em 2.4em" }}>
        {d.dimensions.map((x) => (
          <div key={x.id} style={{ borderTop: "1px solid var(--line)", paddingTop: "0.6em" }}>
            <div className="big-num" style={{ fontSize: "2.4em" }}>{Math.round((100 * x.weight) / wsum)} %</div>
            <div className="display" style={{ fontSize: "1.3em", margin: "0.2em 0" }}>{x.name}</div>
            <div className="lbl">{x.kind === "cost" ? "Total kostnad över avtalstiden" : `${d.requirements.filter((r) => (r.dimension_ids ?? []).includes(x.id)).length} kopplade krav`}</div>
          </div>
        ))}
      </div>
    </Slide>,
    <Slide key="mat" kicker={mode === "final" ? "Slutlig bedömning" : "Indikativ bedömning"} title={mode === "final" ? "Bedömning efter RFI/RFP" : "Preliminär passform"} foot={foot}>
      <table className="list matrix" style={{ fontSize: "0.8em" }}>
        <thead><tr><th>Leverantör</th>{d.dimensions.map((x) => <th key={x.id} className="dim">{x.name}</th>)}<th style={{ textAlign: "right" }}>Summa</th></tr></thead>
        <tbody>
          {res.map((r) => (
            <tr key={r.vendor.id}>
              <td style={{ padding: "0.45em 0.6em" }}><strong>{r.vendor.name}</strong><div className="lbl">{r.vendor.origin}</div></td>
              {d.dimensions.map((x) => <td key={x.id} style={{ padding: "0.45em 0.6em" }}><Dots value={r.dims[x.id]?.score ?? null} /></td>)}
              <td className="total-cell" style={{ fontSize: "1.6em", padding: "0.45em 0.6em" }}>{r.total.toFixed(0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lbl" style={{ marginTop: "0.8em" }}>{mode === "final" ? "Poäng från leverantörernas svar på kopplade krav och offererad prisbild." : "Preliminär bedömning baserad på publik information och tidigare underlag. Verifieras i RFI och leverantörsdemos."}{testNote}</p>
    </Slide>,
    <Slide key="rank" kicker="Rangordning" title="Totalpoäng per leverantör" foot={foot}>
      <div style={{ fontSize: "0.85em" }}>
        <StackedRanking
          series={d.dimensions.map((x, i) => ({ label: x.name, color: SERIES[i % SERIES.length] }))}
          rows={res.map((r) => ({ label: r.vendor.name, sub: r.cost ? `${fmtTkr(r.cost.total)} på 5 år` : `Kostnadsnivå ${r.vendor.costLevel}`, total: r.total, parts: contributions(r, d.dimensions, w).map((c) => c.value), flag: r.mustFails.length ? `${r.mustFails.length} must-krav ej uppfyllda` : undefined }))}
        />
      </div>
    </Slide>,
    ...top.map((r) => (
      <Slide key={`v${r.vendor.id}`} kicker={`${res.indexOf(r) + 1}. ${r.vendor.country} · ${r.vendor.type}`} title={r.vendor.name} foot={foot}>
        <div className="grid-3" style={{ gap: "1.6em", fontSize: "0.85em" }}>
          <div>
            <div className="big-num">{r.total.toFixed(0)}</div>
            <div className="lbl" style={{ marginBottom: "1em" }}>totalpoäng av 100</div>
            {d.dimensions.map((x) => <div key={x.id} className="between" style={{ padding: "0.2em 0" }}><span>{x.name}</span><Dots value={r.dims[x.id]?.score ?? null} /></div>)}
            <p className="lbl" style={{ marginTop: "1em" }}>Kostnad: {r.cost ? `${fmtTkr(r.cost.total)} på 5 år (${r.costSource})` : r.vendor.costLevel}</p>
          </div>
          <div><div className="display" style={{ fontSize: "1.4em", color: "var(--petrol)" }}>Styrkor</div><ul>{r.vendor.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          <div><div className="display" style={{ fontSize: "1.4em", color: "#a3362b" }}>Svagheter</div><ul>{r.vendor.weaknesses.map((x, i) => <li key={i}>{x}</li>)}</ul>
            {r.mustFails.length > 0 && <p className="lbl">Ej uppfyllda must-krav: {r.mustFails.slice(0, 4).map((q) => q.title).join(", ")}{r.mustFails.length > 4 ? " m.fl." : ""}</p>}
          </div>
        </div>
      </Slide>
    )),
    <Slide key="cost" kicker="Prisbild" title="Kostnad över fem år" foot={foot}>
      <ul className="clean">
        {[...res].sort((a, b) => (a.cost?.total ?? Infinity) - (b.cost?.total ?? Infinity)).map((r) => (
          <li key={r.vendor.id}>
            <span><strong>{r.vendor.name}</strong> <span className="lbl">· {r.cost ? `${r.costSource === "offert" ? "offert" : "indikativ"}${(r.response?.testdata || r.vendor.indicativePrice?.testdata) ? ", testdata" : ""}` : "endast kostnadsnivå"}</span></span>
            <span className="mono">{r.cost ? `${fmtTkr(r.cost.implementation)} + ${fmtTkr(r.cost.annual)}/år = ${fmtTkr(r.cost.total)}` : r.vendor.costLevel}</span>
          </li>
        ))}
      </ul>
    </Slide>,
  ];
}

function buildAssessmentSlides(d: ProjectData, mode: Mode) {
  const foot = `${d.project.customer} · ${mode === "final" ? "Slutlig bedömning" : "Indikativ bedömning"}`;
  const today = new Date().toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
  const res = results(d, mode).filter((r) => mode === "indicative" || r.response);
  return [
    <Slide key="t" dark foot={today}>
      <div style={{ marginTop: "8%" }}>
        <div className="kicker">{d.project.name}</div>
        <h1 style={{ color: "#fff" }}>{d.project.customer}</h1>
        <h1 style={{ color: "var(--sea)", opacity: 0.8 }}>{mode === "final" ? "Slutlig bedömning." : "Indikativ bedömning."}</h1>
      </div>
    </Slide>,
    ...assessmentCore(d, mode, foot),
    <Slide key="n" dark kicker="Nästa steg" title={mode === "final" ? "Från bedömning till beslut" : "Från indikativ till slutlig bedömning"} foot={foot}>
      <ul style={{ fontSize: "1.2em", lineHeight: 1.7 }}>
        {mode === "final" ? (
          <>
            <li>Leverantörsdemos med {res.slice(0, 2).map((r) => r.vendor.name).join(" och ") || "de främsta leverantörerna"}</li>
            <li>Referenssamtal och verifiering av must-krav</li>
            <li>Förhandling och slutlig rekommendation</li>
          </>
        ) : (
          <>
            <li>Bekräfta shortlist: {res.filter((r) => r.pv.status === "short").map((r) => r.vendor.name).join(", ") || "välj leverantörer"}</li>
            <li>Skicka RFI/RFP med kravlista och prisbilaga</li>
            <li>Läs in svar och gör slutlig bedömning</li>
          </>
        )}
      </ul>
    </Slide>,
  ];
}

// ---------------------------------------------------------------- Slutrapport (steg 4)

function buildReportSlides(d: ProjectData, selectedNeeds: ProjectData["library"]) {
  const mode: Mode = d.rfx.length ? "final" : "indicative";
  const foot = `${d.project.customer} · Slutrapport`;
  const res = results(d, mode).filter((r) => mode === "indicative" || r.response);
  const nul = buildSlides(d, selectedNeeds);
  const winner = res[0], second = res[1];
  const must = d.requirements.filter((r) => r.priority === "must").length;
  const today = new Date().toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
  return [
    <Slide key="t" dark foot={today}>
      <div style={{ marginTop: "8%" }}>
        <div className="kicker">{d.project.name}</div>
        <h1 style={{ color: "#fff" }}>{d.project.customer}</h1>
        <h1 style={{ color: "var(--sea)", opacity: 0.8 }}>Val av affärssystem.</h1>
      </div>
    </Slide>,
    <Slide key="sum" kicker="Sammanfattning" title={winner ? `Vi rekommenderar ${winner.vendor.name}` : "Sammanfattning"} foot={foot}>
      <div className="grid-4" style={{ gap: "2em", marginTop: "0.5em" }}>
        <div><div className="big-num">{selectedNeeds.length}</div><div className="lbl">prioriterade behov</div></div>
        <div><div className="big-num">{d.requirements.length}</div><div className="lbl">krav, varav {must} must have</div></div>
        <div><div className="big-num">{d.projectVendors.length}</div><div className="lbl">leverantörer bedömda</div></div>
        <div><div className="big-num">{winner ? winner.total.toFixed(0) : "-"}</div><div className="lbl">poäng för {winner?.vendor.name ?? "vinnaren"}{second ? `, ${(winner.total - second.total).toFixed(0)} före ${second.vendor.name}` : ""}</div></div>
      </div>
      {winner && (
        <div className="grid-2" style={{ gap: "3em", marginTop: "2.5em" }}>
          <div><div className="kicker">Varför {winner.vendor.name}</div><ul>{winner.vendor.strengths.slice(0, 3).map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          <div><div className="kicker">Att hantera</div><ul>{winner.vendor.weaknesses.slice(0, 3).map((x, i) => <li key={i}>{x}</li>)}{winner.mustFails.length > 0 && <li>{winner.mustFails.length} must-krav ej uppfyllda i svaret</li>}</ul></div>
        </div>
      )}
      <p className="lbl" style={{ marginTop: "1em" }}>{mode === "final" ? "Baserat på slutlig bedömning av RFI/RFP-svar." : "Baserat på indikativ bedömning (Cavendis POV)."}{res.some((r) => r.response?.testdata || r.vendor.indicativePrice?.testdata) ? " Underlaget innehåller testdata." : ""}</p>
    </Slide>,
    ...nul.slice(2, 6),
    ...assessmentCore(d, mode, foot),
    <Slide key="n" dark kicker="Nästa steg" title="Från rekommendation till avtal" foot={foot}>
      <ul style={{ fontSize: "1.2em", lineHeight: 1.7 }}>
        <li>Fördjupade demos och referenssamtal med {res.slice(0, 2).map((r) => r.vendor.name).join(" och ")}</li>
        <li>Avtals- och prisförhandling utifrån prisbilagan</li>
        <li>Planering av implementation och förändringsarbete</li>
      </ul>
    </Slide>,
  ];
}
