# Cavendi ERP-upphandling

Webbapp (React + Vite) med API i `shared/api/handler.ts` som körs på tre sätt:
- lokalt via `server/index.ts` (data i `data/store.json`, eller Neon om `DATABASE_URL` är satt),
- på Vercel via `server/vercel.ts` (Neon, byggs av `scripts/build-vercel.mjs` till `.vercel/output`),
- i webbläsaren för den publicerade förhandsvisningen (`src/preview/init.ts`, `VITE_PREVIEW=1`).

Regler:
- All affärslogik i `shared/`, inte i `server/` eller `src/`, så att alla tre körsätt beter sig lika.
- Gränssnittet är på svenska. Använd inte tankstreck (– eller —) i text som syns för användaren.
- Kör `npx tsc -p .` och `npm run build:vercel` innan commit.
