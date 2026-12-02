// Bygger appen för Vercel med Build Output API (v3):
//   .vercel/output/static            webbgränssnittet (Vite)
//   .vercel/output/functions/api.func  API:t som en Node-funktion
import { build } from "esbuild";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, ".vercel/output");
fs.rmSync(out, { recursive: true, force: true });

console.log("1/3 Bygger webbgränssnittet");
execSync("npx vite build --outDir .vercel/output/static --emptyOutDir", { cwd: root, stdio: "inherit" });

console.log("2/3 Bygger API-funktionen");
const fn = path.join(out, "functions/api.func");
fs.mkdirSync(fn, { recursive: true });
await build({
  entryPoints: [path.join(root, "server/vercel.ts")],
  outfile: path.join(fn, "index.cjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  sourcemap: false,
  logLevel: "warning",
  footer: { js: "module.exports = module.exports.default || module.exports;" },
});
fs.writeFileSync(
  path.join(fn, ".vc-config.json"),
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 300 }, null, 2),
);

console.log("3/3 Skriver routning");
fs.writeFileSync(
  path.join(out, "config.json"),
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "^/api(/.*)?$", dest: "/api" },
        { handle: "filesystem" },
        { src: "^/(.*)$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);
console.log("Klart: .vercel/output");
