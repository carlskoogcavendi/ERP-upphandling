# Arbeta i projektet

## Första gången
1. Installera Node 22 eller senare och Git.
2. Klona repot och installera beroenden:
   ```bash
   git clone https://github.com/<organisation>/cavendi-upphandling.git
   cd cavendi-upphandling
   npm install
   ```
3. Starta lokalt: `npm run dev` och öppna http://localhost:5173. Data sparas i `data/store.json` på din dator.

## Göra en ändring
1. Skapa en gren: `git checkout -b min-andring`
2. Gör ändringen, kontrollera med `npx tsc -p .`
3. `git add -A && git commit -m "Beskriv ändringen"` och `git push -u origin min-andring`
4. Öppna en pull request på GitHub. Vercel bygger automatiskt en förhandsversion av grenen och länkar den i pull requesten.
5. När någon granskat och godkänt: slå ihop (merge) till `main`. Då uppdateras produktionen automatiskt.

Pusha inte direkt till `main`.
