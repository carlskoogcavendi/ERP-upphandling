// Lokal server. Lagring i data/store.json, eller i Neon om DATABASE_URL är satt.
import path from "node:path";
import fs from "node:fs";
import { configureApi, handle, initApi, type Store } from "../shared/api/handler.ts";
import { aiConfigured, generateJson } from "./ai.ts";
import { createApp, type Exec } from "./app.ts";
import { createNeonExec } from "./neon.ts";

const ai = aiConfigured() ? generateJson : null;
const demo = process.env.NO_DEMO ? false : true;
const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
let exec: Exec;

if (databaseUrl) {
  configureApi({ ai, aiLabel: "Claude via API-nyckel", demo });
  exec = createNeonExec(databaseUrl);
  console.log("Lagring: Neon (DATABASE_URL)");
} else {
  const DATA_DIR = process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "../data");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const FILE = path.join(DATA_DIR, "store.json");
  let pending: NodeJS.Timeout | null = null;
  let latest: Store | null = null;
  const writeNow = () => {
    if (!latest) return;
    fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(latest));
    fs.renameSync(`${FILE}.tmp`, FILE);
    pending = null;
  };
  initApi({
    load: () => (fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, "utf8")) as Store) : null),
    save: (s) => {
      latest = s;
      if (!pending) pending = setTimeout(writeNow, 50);
    },
    ai,
    aiLabel: "Claude via API-nyckel",
    demo,
  });
  process.on("SIGINT", () => (writeNow(), process.exit(0)));
  process.on("SIGTERM", () => (writeNow(), process.exit(0)));
  exec = handle;
  console.log(`Lagring: ${FILE}`);
}

const app = createApp(exec, { distDir: path.resolve(import.meta.dirname, "../dist") });
const PORT = Number(process.env.PORT ?? 3001);
app.listen(PORT, () => console.log(`Cavendi Upphandling på http://localhost:${PORT}`));
