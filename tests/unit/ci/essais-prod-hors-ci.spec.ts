// Les essais Playwright CONTRE LA PRODUCTION (tests/e2e-prod) ne tournent jamais dans la CI normale,
// et leur garde refuse toute cible hors https://axion-ia.com sans accord explicite.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ecritureAutorisee, MOTIF_ADRESSE_ESSAI, verifierCible } from "../../e2e-prod/garde";

const racine = process.cwd();
const lire = (f: string) => readFileSync(join(racine, f), "utf8");

const MOTIFS_INTERDITS = ["tests/e2e-prod", "playwright.prod.config", "scripts/e2e-prod"];

/** Fonctions pures : testées plus bas sur des contenus FACTICES, pour prouver que le garde rougit. */
function fichiersQuiMentionnent(contenus: Record<string, string>): string[] {
  return Object.entries(contenus)
    .filter(([, t]) => MOTIFS_INTERDITS.some((m) => t.includes(m)))
    .map(([f]) => f);
}
function scriptsQuiVisent(scripts: Record<string, string>): string[] {
  return Object.entries(scripts)
    .filter(([, c]) => MOTIFS_INTERDITS.some((m) => c.includes(m)))
    .map(([n]) => n);
}
/** Vrai si une liste de motifs (include / testDir / testMatch) peut embarquer tests/e2e-prod. */
function embarqueEssaisProd(motifs: string[]): boolean {
  return motifs.some(
    (m) => /e2e-prod/.test(m) || /^(\.\/)?tests\/?(\*\*.*)?$/.test(m) || m === "**/*",
  );
}
function motifsDe(source: string, cle: "include" | "testDir" | "testMatch"): string[] {
  const m = new RegExp(`${cle}:\\s*(\\[[\\s\\S]*?\\]|"[^"]*")`).exec(source);
  if (!m) return [];
  return [...(m[1] ?? "").matchAll(/"([^"]*)"/g)].map((x) => x[1] ?? "");
}

const dossierWorkflows = join(racine, ".github/workflows");
const workflows = Object.fromEntries(
  readdirSync(dossierWorkflows)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => [f, readFileSync(join(dossierWorkflows, f), "utf8")]),
);

describe("essais en production : hors CI", () => {
  it("la config Playwright par défaut ne lit que tests/e2e", () => {
    expect(lire("playwright.config.ts")).toMatch(/testDir:\s*"\.\/tests\/e2e"/);
  });
  it("lit bien des workflows (le garde ne passe pas à vide)", () => {
    expect(Object.keys(workflows).length).toBeGreaterThan(10);
    expect(Object.keys(workflows)).toContain("ci.yml");
  });
  it("AUCUN workflow (.yml/.yaml) ne mentionne tests/e2e-prod ni playwright.prod.config", () => {
    expect(fichiersQuiMentionnent(workflows)).toEqual([]);
  });
  it("aucun script de package.json ne vise les essais en production", () => {
    const pkg = JSON.parse(lire("package.json")) as { scripts: Record<string, string> };
    expect(scriptsQuiVisent(pkg.scripts)).toEqual([]);
  });
  it("vitest.config.ts et playwright.config.ts n'embarquent pas tests/e2e-prod", () => {
    const vitest = lire("vitest.config.ts");
    const pw = lire("playwright.config.ts");
    const inclusVitest = motifsDe(vitest, "include");
    expect(inclusVitest.length).toBeGreaterThan(3);
    expect(embarqueEssaisProd(inclusVitest)).toBe(false);
    const motifsPw = [...motifsDe(pw, "testDir"), ...motifsDe(pw, "testMatch")];
    expect(motifsPw.length).toBeGreaterThan(0);
    expect(embarqueEssaisProd(motifsPw)).toBe(false);
  });
  it("le garde rougit : workflow, script et motifs factices en mémoire", () => {
    expect(
      fichiersQuiMentionnent({
        "faux.yml": "run: npx playwright test -c playwright.prod.config.ts",
      }),
    ).toEqual(["faux.yml"]);
    expect(fichiersQuiMentionnent({ "faux.yaml": "run: ls tests/e2e-prod" })).toEqual([
      "faux.yaml",
    ]);
    expect(fichiersQuiMentionnent({ "propre.yml": "run: pnpm test" })).toEqual([]);
    expect(
      scriptsQuiVisent({
        "e2e:prod": "playwright test -c playwright.prod.config.ts",
        test: "vitest",
      }),
    ).toEqual(["e2e:prod"]);
    expect(embarqueEssaisProd(["tests/e2e-prod/**/*.spec.ts"])).toBe(true);
    expect(embarqueEssaisProd(["tests/**/*.spec.ts"])).toBe(true);
    expect(embarqueEssaisProd(["./tests"])).toBe(true);
    expect(embarqueEssaisProd(["tests/unit/**/*.spec.ts", "src/**/*.spec.ts"])).toBe(false);
    expect(motifsDe('testDir: "./tests/e2e-prod",', "testDir")).toEqual(["./tests/e2e-prod"]);
  });
});

describe("garde de cible", () => {
  it("refuse sans BASE_URL, en CI, en http et hors axion-ia.com", () => {
    expect(() => verifierCible({})).toThrow(/BASE_URL/);
    expect(() => verifierCible({ BASE_URL: "https://axion-ia.com", CI: "true" })).toThrow(/CI/);
    expect(() => verifierCible({ BASE_URL: "http://axion-ia.com" })).toThrow(/https/);
    expect(() => verifierCible({ BASE_URL: "https://exemple.com" })).toThrow(/hors axion-ia/);
  });
  it("accepte la prod, et une autre cible seulement avec E2E_PROD_HOTE_LIBRE=1", () => {
    expect(verifierCible({ BASE_URL: "https://axion-ia.com/fr" })).toBe("https://axion-ia.com");
    expect(verifierCible({ BASE_URL: "https://pre.exemple.com", E2E_PROD_HOTE_LIBRE: "1" })).toBe(
      "https://pre.exemple.com",
    );
  });
  it("lecture seule par défaut", () => {
    expect(ecritureAutorisee({})).toBe(false);
    expect(ecritureAutorisee({ E2E_PROD_ECRITURE: "1" })).toBe(true);
  });
  it("n'accepte que des adresses <persona>+essai@", () => {
    expect(MOTIF_ADRESSE_ESSAI.test("camille+essai@exemple.fr")).toBe(true);
    expect(MOTIF_ADRESSE_ESSAI.test("camille@exemple.fr")).toBe(false);
    expect(MOTIF_ADRESSE_ESSAI.test("camille+test@exemple.fr")).toBe(false);
  });
});
