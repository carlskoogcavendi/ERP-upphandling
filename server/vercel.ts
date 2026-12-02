// Ingång för Vercel (serverlös funktion). Byggs till .vercel/output av scripts/build-vercel.mjs.
import { configureApi } from "../shared/api/handler.ts";
import { aiConfigured, generateJson } from "./ai.ts";
import { createApp } from "./app.ts";
import { createNeonExec } from "./neon.ts";
import { HttpError } from "../shared/api/handler.ts";

configureApi({ ai: aiConfigured() ? generateJson : null, aiLabel: "Claude via API-nyckel", demo: !process.env.NO_DEMO });

const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const exec = databaseUrl
  ? createNeonExec(databaseUrl)
  : async () => {
      throw new HttpError(503, "Databasen är inte kopplad. Koppla Neon till projektet i Vercel (Storage) så att DATABASE_URL sätts.");
    };

export default createApp(exec);
