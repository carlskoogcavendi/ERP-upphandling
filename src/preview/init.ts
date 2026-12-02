// Förhandsvisning: API:t körs i webbläsaren. Data sparas i webbläsarens lokala lagring, AI via Claude i visningsappen.
import { handle, initApi, resetStore, type AiRequest, type Store } from "../../shared/api/handler";

const KEY = "cavendi.preview.v3";

type SampleFn = { json: (input: string, opts?: object) => Promise<unknown> };
const claude = () => (window as unknown as { claude?: { use: (n: string) => Promise<unknown> } }).claude;

async function previewAi(req: AiRequest): Promise<unknown> {
  const sample = (await claude()?.use("sample")) as SampleFn | null | undefined;
  if (!sample) throw new Error("AI är inte tillgängligt i den här vyn. Öppna förhandsvisningen i Claude.");
  const prompt = `${req.system}\n\nSvara ENDAST med ett JSON-objekt på formen:\n${req.shape}\n\n${req.prompt}`;
  try {
    return await sample.json(prompt, { cache: false });
  } catch (e) {
    const code = (e as { code?: string }).code;
    const msg: Record<string, string> = {
      not_granted: "Du tillät inte AI för den här sidan.",
      rate_limited: "För många förfrågningar just nu. Försök igen om en stund.",
      invalid_json: "AI-svaret kunde inte tolkas. Försök igen.",
      refused: "AI avböjde förfrågan.",
    };
    throw new Error(msg[code ?? ""] ?? "AI-anropet misslyckades. Försök igen.");
  }
}

let ready = false;
function ensure() {
  if (ready) return;
  ready = true;
  initApi({
    load: () => {
      try {
        const raw = localStorage.getItem(KEY);
        return raw ? (JSON.parse(raw) as Store) : null;
      } catch {
        return null;
      }
    },
    save: (s) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
      } catch {
        /* ingen lagring: data finns kvar tills sidan laddas om */
      }
    },
    ai: previewAi,
    aiLabel: "Claude i förhandsvisningen",
  });
}

export function previewHandle(method: string, url: string, body: unknown, user: string) {
  ensure();
  return handle(method, url, body, user);
}

export function resetPreview() {
  ensure();
  resetStore();
}
