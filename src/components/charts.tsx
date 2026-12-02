import { useEffect, useRef, useState, type ReactNode } from "react";

/** Validerad kategorisk palett (fast ordning, cyklas aldrig). */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return <div className="tooltip" style={{ left: x, top: y }}>{children}</div>;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}><i style={{ background: i.color }} />{i.label}</span>
      ))}
    </div>
  );
}

/** Horisontella staplade staplar: totalpoäng uppdelad på dimensioner. */
export function StackedRanking({ rows, series }: { rows: { label: string; sub?: string; total: number; parts: number[]; flag?: string }[]; series: { label: string; color: string }[] }) {
  const [hover, setHover] = useState<{ x: number; y: number; r: number; s: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} style={{ position: "relative" }}>
      <Legend items={series} />
      <div className="stack-rows">
        {rows.map((r, ri) => (
          <div className="stack-row" key={r.label}>
            <div className="stack-label">
              <div className="title-cell">{r.label}</div>
              {r.sub && <div className="small muted">{r.sub}</div>}
              {r.flag && <div className="small" style={{ color: "#a3362b" }}>{r.flag}</div>}
            </div>
            <div className="stack-track">
              {r.parts.map((v, si) =>
                v > 0 ? (
                  <div
                    key={si}
                    className="stack-seg"
                    style={{ width: `${v}%`, background: series[si].color }}
                    onMouseMove={(e) => {
                      const b = box.current!.getBoundingClientRect();
                      setHover({ x: e.clientX - b.left, y: e.clientY - b.top, r: ri, s: si });
                    }}
                    onMouseLeave={() => setHover(null)}
                  />
                ) : null,
              )}
            </div>
            <div className="stack-total">{r.total.toFixed(0)}</div>
          </div>
        ))}
      </div>
      <div className="stack-axis"><span /><div>{[0, 25, 50, 75, 100].map((t) => <span key={t} style={{ left: `${t}%` }}>{t}</span>)}</div><span /></div>
      {hover && (
        <Tip x={hover.x} y={hover.y}>
          <strong>{rows[hover.r].label}</strong>
          <br />
          {series[hover.s].label}: {rows[hover.r].parts[hover.s].toFixed(1).replace(".", ",")} poäng
        </Tip>
      )}
    </div>
  );
}

/** Spridningsdiagram: kostnad (x) mot funktionell passform (y). Punkterna namnges direkt. */
export function CostFitScatter({ points, years }: { points: { label: string; cost: number | null; fit: number; color: string }[]; years: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 320, L = 56, Rr = 24, T = 16, B = 44;
  const pts = points.filter((p) => p.cost != null) as { label: string; cost: number; fit: number; color: string }[];
  const maxC = Math.max(1, ...pts.map((p) => p.cost)) * 1.1;
  const x = (c: number) => L + (c / maxC) * (w - L - Rr);
  const y = (f: number) => T + (1 - f / 100) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * maxC);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <svg width={w} height={H} role="img" aria-label="Kostnad mot passform">
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={L} x2={w - Rr} y1={y(t)} y2={y(t)} stroke="#e3eaea" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9ca3af">{t}</text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <text key={i} x={x(t)} y={H - B + 18} textAnchor="middle" fontSize="11" fill="#9ca3af">{w < 520 && i % 2 ? "" : `${Math.round(t / 1e6 * 10) / 10} Mkr`}</text>
        ))}
        <text x={(L + w - Rr) / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="#475569">Total kostnad {years} år</text>
        <text x={14} y={(T + H - B) / 2} textAnchor="middle" fontSize="12" fill="#475569" transform={`rotate(-90 14 ${(T + H - B) / 2})`}>Funktionell passform</text>
        {pts.map((p, i) => (
          <g key={p.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "default" }}>
            <circle cx={x(p.cost)} cy={y(p.fit)} r={14} fill="transparent" />
            <circle cx={x(p.cost)} cy={y(p.fit)} r={7} fill={p.color} stroke="#fff" strokeWidth={2} />
            <text x={x(p.cost) > w - 150 ? x(p.cost) - 11 : x(p.cost) + 11} y={y(p.fit) + 4} textAnchor={x(p.cost) > w - 150 ? "end" : "start"} fontSize="12" fill="#1a1b1c">{p.label}</text>
          </g>
        ))}
      </svg>
      {hover != null && (
        <Tip x={x(pts[hover].cost)} y={y(pts[hover].fit) - 8}>
          <strong>{pts[hover].label}</strong><br />Passform {pts[hover].fit.toFixed(0)} · {Math.round(pts[hover].cost / 1000).toLocaleString("sv-SE")} tkr
        </Tip>
      )}
      {points.some((p) => p.cost == null) && <p className="small faint">Saknar prisbild: {points.filter((p) => p.cost == null).map((p) => p.label).join(", ")}</p>}
    </div>
  );
}

/** Linjediagram: totalpoäng per leverantör när priskänsligheten varierar. */
export function SensitivityLines({ xs, series, current }: { xs: number[]; series: { label: string; color: string; ys: number[] }[]; current: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hx, setHx] = useState<number | null>(null);
  const H = 280, L = 40, Rr = 16, T = 12, B = 40;
  const minX = xs[0], maxX = xs[xs.length - 1];
  const all = series.flatMap((s) => s.ys);
  const lo = Math.max(0, Math.floor((Math.min(...all) - 5) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max(...all) + 5) / 10) * 10);
  const x = (v: number) => L + ((v - minX) / (maxX - minX)) * (w - L - Rr);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const yt: number[] = [];
  for (let t = lo; t <= hi; t += 10) yt.push(t);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <Legend items={series} />
      <svg
        width={w}
        height={H}
        role="img"
        aria-label="Känslighet för priskänslighet"
        onMouseMove={(e) => {
          const b = (e.currentTarget as SVGElement).getBoundingClientRect();
          const px = e.clientX - b.left;
          let best = 0;
          xs.forEach((v, i) => Math.abs(x(v) - px) < Math.abs(x(xs[best]) - px) && (best = i));
          setHx(best);
        }}
        onMouseLeave={() => setHx(null)}
      >
        {yt.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - Rr} y1={y(t)} y2={y(t)} stroke="#e3eaea" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#9ca3af">{t}</text>
          </g>
        ))}
        {[0, 0.5, 1, 1.5, 2, 2.5, 3].filter((v) => v >= minX && v <= maxX).map((v) => (
          <text key={v} x={x(v)} y={H - B + 18} textAnchor="middle" fontSize="11" fill="#9ca3af">{v === 1 ? "1 (modell)" : `${v}`.replace(".", ",")}</text>
        ))}
        <text x={(L + w - Rr) / 2} y={H - 4} textAnchor="middle" fontSize="12" fill="#475569">Priskänslighet (multiplikator på kostnadens vikt)</text>
        <line x1={x(current)} x2={x(current)} y1={T} y2={H - B} stroke="#1a1b1c" strokeDasharray="3 3" />
        {series.map((s) => (
          <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2} points={s.ys.map((v, i) => `${x(xs[i])},${y(v)}`).join(" ")} />
        ))}
        {hx != null && (
          <>
            <line x1={x(xs[hx])} x2={x(xs[hx])} y1={T} y2={H - B} stroke="#9ca3af" />
            {series.map((s) => <circle key={s.label} cx={x(xs[hx])} cy={y(s.ys[hx])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
          </>
        )}
      </svg>
      {hx != null && (
        <Tip x={x(xs[hx])} y={T + 10}>
          <strong>Priskänslighet {xs[hx].toFixed(1).replace(".", ",")}</strong>
          {[...series].sort((a, b) => b.ys[hx] - a.ys[hx]).map((s) => <div key={s.label}>{s.label}: {s.ys[hx].toFixed(0)}</div>)}
        </Tip>
      )}
    </div>
  );
}
