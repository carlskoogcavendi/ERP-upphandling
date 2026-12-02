# Cavendi · ERP-upphandling

Verktyg för Cavendis ERP-upphandlingar i fyra steg: behov & nuläge, krav, leverantörer och rapport & analys.
Flera projekt parallellt, flera användare mot samma server.

## Kom igång

```bash
npm install
npm run build
npm start            # http://localhost:3001
```

Utveckling med hot reload: `npm run dev` (webb på http://localhost:5173, API på 3001).

AI-förslag (krav, bedömningsmodell, skriftlig rekommendation) kräver att `ANTHROPIC_API_KEY` är satt på servern. Utan nyckel fungerar allt annat.

Data sparas lokalt i `data/store.json` (radera filen för att börja om med demodata). Med `DATABASE_URL` satt används Neon i stället.

## Drift på Vercel

- `vercel.json` och `scripts/build-vercel.mjs` bygger webbgränssnittet och API:t (en Node-funktion) med Vercels Build Output API.
- Data lagras i Neon Postgres i tabellen `app_store` (ett JSON-dokument med versionsnummer). Samtidiga ändringar skyddas med optimistisk låsning. De 50 senaste versionerna finns i `app_store_history`.
- Inloggning med teamets gemensamma lösenord (`APP_PASSWORD`). Utan lösenord vägrar appen att starta på Vercel.
- Miljövariabler: se `.env.example`.

Återställa en tidigare version i Neon (SQL Editor):

```sql
SELECT version, saved_at, saved_by FROM app_store_history ORDER BY version DESC LIMIT 20;
UPDATE app_store SET data = (SELECT data FROM app_store_history WHERE version = 123), version = version + 1 WHERE id = 1;
```

## Struktur

| Sökväg | Innehåll |
|---|---|
| `shared/api/handler.ts` | Hela API:t. Körs på servern och i förhandsvisningen |
| `server/app.ts` | Express-app (gemensam för lokal drift och Vercel) |
| `server/index.ts` | Lokal server: lagring i JSON-fil eller Neon |
| `server/vercel.ts`, `server/neon.ts` | Vercel-funktion och lagring i Neon Postgres |
| `server/auth.ts` | Inloggning med teamlösenord |
| `src/` | Webbgränssnitt (React) |
| `shared/seed-data.ts` | **Testdata**: longlist av behov, kravbibliotek och grundkoppling behov till krav |
| `shared/vendors-seed.ts` | Leverantörsbibliotek (Cavendis POV från ERP onepagers) och standarddimensioner |
| `shared/costModel.ts` | Kostnadsdrivare, kundvolymer och kostnadsberäkning (prisbilaga) |
| `shared/scoring.ts` | Bedömningsmodell: indikativ och slutlig poäng, kostnadspoäng |
| `shared/excel.ts` | Excel: självskattning, RFI/RFP och inläsning av leverantörssvar |
| `shared/processes.ts` | **Utkast**: standardiserad processlista för ekonomiflödet i självskattningen |
| `shared/assessment.ts` | Självskattningens områden, påståenden och skala |
| `shared/demo.ts` | Demoprojektets fiktiva data, inklusive TESTDATA-svar från tre leverantörer |

## Poängberäkning

- **Indikativ:** Cavendis POV-poäng (1-5) per dimension, med möjlighet att justera per projekt. Kostnad räknas från indikativ prislista, annars från kostnadsnivå (Låg = 5, Hög = 1).
- **Slutlig:** Poäng per dimension = 5 x viktat snitt av svaren på kopplade krav. Svar: Standard 1, Konfiguration 0,85, Tredjepart 0,6, Anpassning 0,4, Stöds ej 0. Vikt per krav: Must 3, Should 2, Nice 1. Dimensioner utan kopplade krav behåller indikativ poäng.
- **Kostnad:** Billigaste leverantör får 5, övriga 5 x billigast / egen total kostnad.
- **Totalpoäng:** Viktat snitt av dimensionerna, 0-100. Priskänsligheten i steg 4 multiplicerar kostnadens vikt.

## Byta testdata

- **Behov och krav:** importera i appen under *Bibliotek > Importera*, eller ersätt `shared/seed-data.ts` och radera `data/store.json`.
- **Leverantörer:** redigera i appen under *Bibliotek > Leverantörer*. Visma Net, Xledger och Unit4 ERPx har indikativa testpriser, markerade som testdata.
- **Självskattning:** påståenden i `shared/assessment.ts`, processlistan i `shared/processes.ts`.

## Förhandsvisning utan server

`VITE_PREVIEW=1 npx vite build --outDir dist-preview` bygger en version där API:t körs i webbläsaren
(data i webbläsarens lokala lagring). Används för den publicerade förhandsvisningen.
