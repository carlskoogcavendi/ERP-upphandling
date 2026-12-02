import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, MemoryRouter, NavLink, Route, Routes, Navigate } from "react-router-dom";
import "./styles.css";
import { ToastProvider, Modal } from "./components/ui";
import { AuthGate } from "./components/AuthGate";
import { PREVIEW, currentUser, setCurrentUser, confirmDialog } from "./api";
import logoUrl from "./assets/img/cavendi-logo-white.png";
import iconUrl from "./assets/img/cavendi-icon.png";
import Projects from "./pages/Projects";
import Library from "./pages/Library";
import ProjectLayout from "./pages/ProjectLayout";
import ProjectOverview from "./pages/ProjectOverview";
import Step1 from "./pages/Step1";
import Step2 from "./pages/Step2";
import Step3 from "./pages/Step3";
import Step4 from "./pages/Step4";
import Presentation from "./pages/Presentation";

function TopBar() {
  const [user, setUser] = useState(currentUser());
  const [editing, setEditing] = useState(!currentUser());
  const [draft, setDraft] = useState(user);
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <NavLink to="/"><img src={logoUrl} alt="Cavendi Management Consulting" /></NavLink>
        <nav>
          <NavLink to="/" end>Projekt</NavLink>
          <NavLink to="/bibliotek">Bibliotek</NavLink>
          {PREVIEW && <ResetPreview />}
          <button className="user" onClick={() => setEditing(true)} title="Byt namn">{user || "Ange namn"}</button>
        </nav>
      </div>
      {editing && (
        <Modal title="Vem arbetar?" onClose={() => user && setEditing(false)}>
          <p className="muted">Ditt namn visas på projekt du ändrar, så att kollegor ser vem som senast arbetat i dem.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              setCurrentUser(draft.trim());
              setUser(draft.trim());
              setEditing(false);
            }}
          >
            <label className="field"><span>Namn</span><input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
            <div className="actions"><button className="btn primary" type="submit">Spara</button></div>
          </form>
        </Modal>
      )}
    </header>
  );
}

function ResetPreview() {
  return (
    <button
      className="user"
      title="Förhandsvisningen sparar data i din webbläsare"
      onClick={async () => {
        if (!(await confirmDialog("Återställa förhandsvisningen till demodata? Allt du ändrat försvinner.", "Återställ"))) return;
        const { resetPreview } = await import("./preview/init");
        resetPreview();
        location.reload();
      }}
    >
      Förhandsvisning · återställ
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      {children}
    </>
  );
}

const Router = PREVIEW ? MemoryRouter : BrowserRouter;
const fav = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
if (fav) fav.href = iconUrl;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <AuthGate>
      <Router>
        <Routes>
          <Route path="/" element={<Shell><Projects /></Shell>} />
          <Route path="/bibliotek" element={<Shell><Library /></Shell>} />
          <Route path="/projekt/:id/presentation/:kind?" element={<Presentation />} />
          <Route path="/projekt/:id" element={<Shell><ProjectLayout /></Shell>}>
            <Route index element={<ProjectOverview />} />
            <Route path="steg-1/:tab?" element={<Step1 />} />
            <Route path="steg-2/:tab?" element={<Step2 />} />
            <Route path="steg-3/:tab?" element={<Step3 />} />
            <Route path="steg-4/:tab?" element={<Step4 />} />
          </Route>
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </Router>
      </AuthGate>
    </ToastProvider>
  </StrictMode>,
);
