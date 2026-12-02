// Lagring i Neon Postgres. Hela appens data ligger som ett JSON-dokument med versionsnummer.
// Varje förfrågan läser senaste versionen, och en ändring skrivs bara om ingen annan hunnit spara emellan
// (optimistisk låsning). De senaste 50 versionerna sparas i app_store_history för återställning.
import { neon } from "@neondatabase/serverless";
import { HttpError, handleScoped, type Store } from "../shared/api/handler.ts";
import type { Exec } from "./app.ts";

/** Taggad SQL-mall som returnerar rader (samma form som Neons serverlösa drivrutin). */
export type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>;
type Row = { version: number; data: Store };

const HISTORY = 50;

export function createNeonExec(databaseUrl: string): Exec {
  return createSqlExec(neon(databaseUrl) as unknown as Sql);
}

export function createSqlExec(sql: Sql): Exec {
  let ready: Promise<unknown> | null = null;
  const init = () =>
    (ready ??= (async () => {
      await sql`CREATE TABLE IF NOT EXISTS app_store (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), updated_by text)`;
      await sql`CREATE TABLE IF NOT EXISTS app_store_history (version int PRIMARY KEY, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(), saved_by text)`;
    })().catch((e) => {
      ready = null;
      throw e;
    }));

  // Förfrågningar i samma instans körs i tur och ordning, eftersom handlern håller lagringen i minnet under en förfrågan.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.catch(() => {});
    return next;
  };

  return (method, url, body, user) =>
    serial(async () => {
      await init();
      for (let attempt = 0; attempt < 4; attempt++) {
        const rows = (await sql`SELECT version, data FROM app_store WHERE id = 1`) as Row[];
        const current = rows[0];
        const { result, changed, store } = await handleScoped(current?.data ?? null, method, url, body, user);
        if (!changed) return result;
        const json = JSON.stringify(store);
        const written = current
          ? ((await sql`UPDATE app_store SET data = ${json}::jsonb, version = version + 1, updated_at = now(), updated_by = ${user || null} WHERE id = 1 AND version = ${current.version} RETURNING version`) as { version: number }[])
          : ((await sql`INSERT INTO app_store (id, version, data, updated_by) VALUES (1, 1, ${json}::jsonb, ${user || null}) ON CONFLICT (id) DO NOTHING RETURNING version`) as { version: number }[]);
        if (written.length) {
          const v = written[0].version;
          await sql`INSERT INTO app_store_history (version, data, saved_by) VALUES (${v}, ${json}::jsonb, ${user || null}) ON CONFLICT (version) DO NOTHING`;
          await sql`DELETE FROM app_store_history WHERE version <= ${v - HISTORY}`;
          return result;
        }
        // Någon annan sparade emellan: läs om och kör förfrågan igen mot senaste data.
      }
      throw new HttpError(409, "Någon annan sparade samtidigt. Försök igen.");
    });
}
