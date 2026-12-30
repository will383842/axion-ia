/**
 * Le contrat des pages et des routes (`.next/types/validator.ts`, produit par `next typegen`) doit
 * rester dans la vérification des types. Il en était sorti sans bruit : `exclude: [".next"]`
 * l'emportait sur `include`. La liste des fichiers est demandée à TypeScript lui-même, sur une
 * arborescence factice portant le vrai `tsconfig.json`.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

const RACINE = process.cwd();
const VALIDATEUR = ".next/types/validator.ts";
const SECURITY = "src/app/.well-known/security.txt/route.ts";

const dossiers: string[] = [];
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

function controles(fichiers: string[]) {
  const racine = mkdtempSync(join(tmpdir(), "types-routes-"));
  dossiers.push(racine);
  for (const f of ["tsconfig.json", ...fichiers]) {
    mkdirSync(dirname(join(racine, f)), { recursive: true });
    const contenu = f === "tsconfig.json" ? readFileSync(join(RACINE, f), "utf8") : "export {};\n";
    writeFileSync(join(racine, f), contenu);
  }
  const lu = ts.readConfigFile(join(racine, "tsconfig.json"), ts.sys.readFile);
  const config = ts.parseJsonConfigFileContent(lu.config, ts.sys, racine);
  return {
    erreurs: [lu.error, ...config.errors].filter(Boolean),
    noms: config.fileNames.map((n) => relative(racine, n).replaceAll("\\", "/")),
  };
}

describe("types des routes contrôlés", () => {
  it("après `next typegen`, validator.ts et security.txt sont contrôlés", () => {
    const { erreurs, noms } = controles(["src/a.ts", VALIDATEUR, SECURITY]);
    expect(erreurs).toEqual([]);
    expect(noms).toContain(VALIDATEUR);
    expect(noms).toContain(SECURITY);
  });

  it("sans `.next` (poste neuf), aucune erreur de configuration", () => {
    const { erreurs, noms } = controles(["src/a.ts", SECURITY]);
    expect(erreurs).toEqual([]);
    expect(noms).toContain(SECURITY);
  });

  it("les types de `next dev` et les sorties de build restent dehors", () => {
    const { noms } = controles([
      "src/a.ts",
      ".next/dev/types/validator.ts",
      ".next/standalone/server.ts",
    ]);
    expect(noms).toEqual(["src/a.ts"]);
  });

  it("la CI produit les types avant de les vérifier, avec ce tsconfig", () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(paquet.scripts["typecheck"]).toBe("tsc --noEmit");
    const ci = readFileSync(join(RACINE, ".github/workflows/ci.yml"), "utf8");
    const typegen = ci.indexOf("run: pnpm exec next typegen");
    expect(typegen).toBeGreaterThan(-1);
    expect(ci.indexOf("run: pnpm typecheck")).toBeGreaterThan(typegen);
  });
});
