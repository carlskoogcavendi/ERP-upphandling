export const PREVIEW = import.meta.env.VITE_PREVIEW === "1";

let memUser = "";
export function currentUser(): string {
  try {
    return localStorage.getItem("cavendi.user") ?? memUser;
  } catch {
    return memUser;
  }
}
export function setCurrentUser(name: string) {
  memUser = name;
  try {
    localStorage.setItem("cavendi.user", name);
  } catch {
    /* ingen lagring */
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  if (PREVIEW) {
    const { previewHandle } = await import("./preview/init");
    const res = await previewHandle(method, url, body, currentUser());
    if (!("json" in res)) throw new Error("Oväntat svar.");
    return res.json as T;
  }
  const headers: Record<string, string> = { "X-User": encodeURIComponent(currentUser()) };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers, body: payload });
  if (res.status === 401) window.dispatchEvent(new Event("cavendi:unauthorized"));
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Fel ${res.status}`);
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body?: unknown) => request<T>("POST", url, body ?? {}),
  put: <T>(url: string, body: unknown) => request<T>("PUT", url, body),
  del: (url: string) => request<void>("DELETE", url),
};

/** Laddar ner en fil från API:t (Excel). */
export async function download(url: string, fallbackName: string) {
  if (PREVIEW) {
    const { previewHandle } = await import("./preview/init");
    const res = await previewHandle("GET", url, undefined, currentUser());
    if (!("file" in res)) throw new Error("Oväntat svar.");
    const blob = new Blob([res.file.data as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const claude = (window as unknown as { claude?: { use: (n: string) => Promise<{ save: (f: { filename: string; data: Blob }) => Promise<unknown> } | null> } }).claude;
    const downloads = claude ? await claude.use("downloads") : null;
    if (downloads) {
      await downloads.save({ filename: res.file.filename, data: blob }).catch((e: { message?: string }) => {
        throw new Error(e?.message ? `Nedladdningen avbröts: ${e.message}` : "Nedladdningen avbröts.");
      });
      return;
    }
    saveBlob(blob, res.file.filename);
    return;
  }
  const res = await fetch(url, { headers: { "X-User": encodeURIComponent(currentUser()) } });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error ?? `Fel ${res.status}`);
  }
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = cd.match(/filename\*=UTF-8''([^;]+)/);
  const name = m ? decodeURIComponent(m[1]) : fallbackName;
  saveBlob(await res.blob(), name);
}

function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Bekräftelsedialog i sidan (window.confirm fungerar inte överallt). */
export function confirmDialog(message: string, okLabel = "Ta bort"): Promise<boolean> {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.innerHTML = `<div class="modal" role="alertdialog" style="width:min(460px,100%)"><p style="font-size:16px"></p><div class="actions"><button class="btn ghost" data-a="no">Avbryt</button><button class="btn primary" data-a="yes"></button></div></div>`;
    wrap.querySelector("p")!.textContent = message;
    wrap.querySelector('[data-a="yes"]')!.textContent = okLabel;
    const done = (v: boolean) => {
      wrap.remove();
      window.removeEventListener("keydown", onKey, true);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        done(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    wrap.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest("[data-a]")?.getAttribute("data-a");
      if (a) done(a === "yes");
      else if (e.target === wrap) done(false);
    });
    document.body.appendChild(wrap);
    (wrap.querySelector('[data-a="yes"]') as HTMLButtonElement).focus();
  });
}
