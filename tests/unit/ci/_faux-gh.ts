/**
 * Aide de test (aucun `describe` ici) : EXÉCUTE le script `run:` d'une étape de workflow avec un faux
 * `gh`. Le faux applique le vrai filtre `-q`/`--jq` (par `jq`) à des réponses d'API fournies par le
 * test, et note chaque appel. Une route à `null`, ou absente, répond en erreur comme une API muette
 * (`{ coupe }` : réponse partielle puis erreur, comme un appel tué par `timeout`).
 * `{ successives: [r1, r2] }` : r1 au premier appel de la route, r2 aux suivants.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** `[motif (RegExp) sur le chemin d'API, réponse]` : la première route qui correspond gagne. */
export type Route = [string, unknown];

const FAUX_GH = `#!/usr/bin/env node
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const args = process.argv.slice(2);
fs.appendFileSync(process.env.FAUX_APPELS, args.join(" ").replace(/\\n/g, " ") + "\\n");
if (args[0] !== "api") process.exit(0);
if (args.includes("-f") || args.includes("-X")) process.exit(0);
const chemin = args[1];
const i = args.findIndex((a) => a === "-q" || a === "--jq");
const route = JSON.parse(fs.readFileSync(process.env.FAUX_ROUTES, "utf8"))
  .find(([motif]) => new RegExp(motif).test(chemin));
if (route && route[1] && route[1].successives) {
  const n = fs.readFileSync(process.env.FAUX_APPELS, "utf8").split("\\n").filter((l) => new RegExp(route[0]).test(l)).length;
  route[1] = route[1].successives[Math.min(n, route[1].successives.length) - 1];
}
if (!route || route[1] === null) { process.stderr.write("HTTP 500\\n"); process.exit(1); }
// \`{ coupe: "…" }\` : appel interrompu (délai dépassé) après avoir écrit une réponse partielle.
if (route[1].coupe !== undefined) { process.stdout.write(route[1].coupe); process.exit(124); }
const corps = typeof route[1] === "string" ? route[1] : JSON.stringify(route[1]);
// Comme gh 2.107 : un texte en couleurs est refusé sans l'option qui l'accepte.
if (corps.includes(String.fromCharCode(27)) && !args.includes("--allow-escape-sequences")) { process.stderr.write("terminal escape sequences"); process.exit(1); }
if (i < 0) { process.stdout.write(corps); process.exit(0); }
const r = spawnSync("jq", ["-r", args[i + 1]], { input: corps, encoding: "utf8" });
process.stdout.write(r.stdout); process.stderr.write(r.stderr); process.exit(r.status);
`;

/** Script `run: |` d'une étape, retrouvée par son job puis son nom. */
export function scriptDeLEtape(workflow: string, job: string, etape: string): string {
  const yaml = readFileSync(path.join(process.cwd(), ".github", "workflows", workflow), "utf8");
  const lignes = yaml.replace(/\r/g, "").split("\n");
  let i = lignes.indexOf(`  ${job}:`);
  if (i < 0) throw new Error(`job ${job} introuvable dans ${workflow}`);
  i = lignes.findIndex((l, n) => n > i && l === `      - name: ${etape}`);
  if (i < 0) throw new Error(`étape « ${etape} » introuvable dans ${workflow}`);
  i = lignes.findIndex((l, n) => n > i && l === "        run: |");
  const corps: string[] = [];
  for (const l of lignes.slice(i + 1)) {
    if (l !== "" && !l.startsWith(" ".repeat(10))) break;
    corps.push(l.slice(10));
  }
  return corps.join("\n");
}

export function jouer(script: string, routes: Route[], env: Record<string, string>) {
  const dossier = mkdtempSync(path.join(tmpdir(), "faux-gh-"));
  try {
    const f = (nom: string) => path.join(dossier, nom);
    writeFileSync(f("gh"), FAUX_GH);
    chmodSync(f("gh"), 0o755);
    writeFileSync(f("routes.json"), JSON.stringify(routes));
    writeFileSync(f("etape.sh"), script);
    // Même shell que GitHub Actions pour une étape `run:` sans `shell:` : `bash -e`.
    const r = spawnSync("bash", ["-e", f("etape.sh")], {
      encoding: "utf8",
      env: {
        ...process.env,
        ...env,
        PATH: `${dossier}:${process.env.PATH}`,
        FAUX_ROUTES: f("routes.json"),
        FAUX_APPELS: f("appels"),
        GITHUB_OUTPUT: f("sortie"),
        GITHUB_STEP_SUMMARY: f("resume"),
      },
    });
    const lire = (nom: string) => (existsSync(f(nom)) ? readFileSync(f(nom), "utf8") : "");
    return {
      code: r.status,
      journal: r.stdout + r.stderr,
      appels: lire("appels").split("\n").filter(Boolean),
      sorties: Object.fromEntries(
        lire("sortie")
          .split("\n")
          .filter(Boolean)
          .map((l) => l.split("=", 2) as [string, string]),
      ),
      resume: lire("resume"),
    };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
