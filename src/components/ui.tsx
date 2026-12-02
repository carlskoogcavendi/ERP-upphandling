import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PRIORITIES, type Priority } from "../../shared/types";

// ------------------------------------------------------------ Toast
type ToastFn = (msg: string, kind?: "ok" | "error") => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; kind: string } | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback<ToastFn>((msg, kind = "ok") => {
    setT({ msg, kind });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setT(null), kind === "error" ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && <div className={`toast ${t.kind}`} role="status">{t.msg}</div>}
    </ToastCtx.Provider>
  );
}

// ------------------------------------------------------------ Modal
export function Modal({ title, onClose, children, wide, xl }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; xl?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""} ${xl ? "xl" : ""}`} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Prioritet
export function PrioritySelect({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  return (
    <div className="prio" role="radiogroup" aria-label="Prioritet">
      {PRIORITIES.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          className={`${p.id} ${value === p.id ? "on" : ""}`}
          onClick={() => onChange(p.id)}
          title={p.label}
        >
          {p.short}
        </button>
      ))}
    </div>
  );
}

export const prioLabel = (p: Priority) => PRIORITIES.find((x) => x.id === p)?.label ?? p;

// ------------------------------------------------------------ Mognadsstapel
export interface BarDatum {
  id: string;
  name: string;
  avg: number | null;
  min: number | null;
  max: number | null;
  n: number;
}

/** Horisontella staplar 1-5 med spann (min till max mellan respondenter). En serie, ingen legend. */
export function MaturityBars({ data, showRange = true }: { data: BarDatum[]; showRange?: boolean }) {
  const [hover, setHover] = useState<{ d: BarDatum; x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const pct = (v: number) => ((v - 0) / 5) * 100;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div className="bars">
        {data.map((d) => (
          <div
            className="bar-row"
            key={d.id}
            onMouseMove={(e) => {
              const r = ref.current!.getBoundingClientRect();
              setHover({ d, x: e.clientX - r.left, y: e.clientY - r.top });
            }}
            onMouseLeave={() => setHover(null)}
          >
            <span className="name">{d.name}</span>
            <div className="bar-track">
              {[1, 2, 3, 4, 5].map((t) => (
                <span key={t} className="grid" style={{ left: `${pct(t)}%` }} />
              ))}
              {d.avg != null && <div className="bar-fill" style={{ width: `${pct(d.avg)}%` }} />}
              {showRange && d.min != null && d.max != null && d.max - d.min > 0.05 && (
                <div className="bar-range" style={{ left: `${pct(d.min)}%`, width: `${pct(d.max) - pct(d.min)}%` }} />
              )}
            </div>
            <span className="val">{d.avg != null ? d.avg.toFixed(1).replace(".", ",") : "-"}</span>
          </div>
        ))}
      </div>
      <div className="axis" aria-hidden>
        <span />
        <div className="ticks">
          {[1, 2, 3, 4, 5].map((t) => (
            <span key={t} style={{ left: `${pct(t)}%` }}>{t}</span>
          ))}
        </div>
        <span />
      </div>
      {hover && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <strong>{hover.d.name}</strong>
          <br />
          {hover.d.avg != null
            ? `Snitt ${hover.d.avg.toFixed(1)} · spann ${hover.d.min!.toFixed(1)}-${hover.d.max!.toFixed(1)} · ${hover.d.n} svar`
            : "Inga svar"}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------ Filuppladdning
export function DropZone({ onFiles, accept, label, multiple = true }: { onFiles: (f: File[]) => void; accept: string; label: ReactNode; multiple?: boolean }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`dropzone ${over ? "over" : ""}`}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      }}
    >
      {label}
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </div>
  );
}

// ------------------------------------------------------------ Spec-flik
export interface SpecDef {
  purpose: string;
  inputs: string[];
  activities: string[];
  outputs: string[];
  checks: { label: string; ok: boolean }[];
}

export function Spec({ spec }: { spec: SpecDef }) {
  return (
    <div className="spec">
      <dl>
        <dt>Syfte</dt>
        <dd>{spec.purpose}</dd>
        <dt>Input</dt>
        <dd><ul>{spec.inputs.map((i) => <li key={i}>{i}</li>)}</ul></dd>
        <dt>Aktiviteter</dt>
        <dd><ul>{spec.activities.map((i) => <li key={i}>{i}</li>)}</ul></dd>
        <dt>Output</dt>
        <dd><ul>{spec.outputs.map((i) => <li key={i}>{i}</li>)}</ul></dd>
        <dt>Klart när</dt>
        <dd>
          {spec.checks.map((c) => (
            <div key={c.label} className={`check ${c.ok ? "ok" : ""}`}>
              <span className="mark">{c.ok ? "✓" : ""}</span>
              <span>{c.label}</span>
            </div>
          ))}
        </dd>
      </dl>
    </div>
  );
}

export function groupBy<T>(items: T[], key: (t: T) => string) {
  const m = new Map<string, T[]>();
  for (const i of items) m.set(key(i), [...(m.get(key(i)) ?? []), i]);
  return m;
}

export function fmtDate(s: string) {
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z");
  return d.toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
}
