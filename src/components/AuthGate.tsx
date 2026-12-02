import { useEffect, useState, type ReactNode } from "react";
import { PREVIEW } from "../api";
import logoUrl from "../assets/img/cavendi-logo-white.png";

/** Visar inloggning när servern kräver teamlösenord. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"checking" | "ok" | "login" | "unconfigured">(PREVIEW ? "ok" : "checking");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (PREVIEW) return;
    fetch("/api/session")
      .then((r) => r.json())
      .then((s: { loggedIn: boolean; configured: boolean }) => setState(!s.configured ? "unconfigured" : s.loggedIn ? "ok" : "login"))
      .catch(() => setState("ok"));
    const onUnauth = () => setState("login");
    window.addEventListener("cavendi:unauthorized", onUnauth);
    return () => window.removeEventListener("cavendi:unauthorized", onUnauth);
  }, []);

  if (state === "ok") return <>{children}</>;
  return (
    <div className="login">
      <div className="login-box">
        <img src={logoUrl} alt="Cavendi Management Consulting" style={{ height: 44 }} />
        <h1 style={{ color: "#fff", fontSize: 40, margin: "40px 0 8px" }}>ERP-upphandling</h1>
        {state === "checking" && <p style={{ color: "var(--sea)" }}>Laddar…</p>}
        {state === "unconfigured" && <p style={{ color: "var(--sea)" }}>Inloggning är inte konfigurerad. Lägg till miljövariabeln APP_PASSWORD i Vercel och gör en ny deploy.</p>}
        {state === "login" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErr("");
              const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
              setBusy(false);
              if (r.ok) setState("ok");
              else setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Inloggningen misslyckades.");
            }}
          >
            <p style={{ color: "var(--sea)" }}>Logga in med teamets lösenord.</p>
            <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Lösenord" aria-label="Lösenord" />
            {err && <p style={{ color: "var(--coral)", margin: "8px 0 0" }}>{err}</p>}
            <button className="btn" style={{ marginTop: 16 }} disabled={busy || !pw}>{busy ? "Loggar in…" : "Logga in"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
