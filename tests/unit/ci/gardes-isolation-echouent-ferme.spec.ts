/**
 * Les trois gardes `*:isolation-check` (trois domaines) ÉCHOUENT FERMÉ.
 *
 * Incident 2026-12 : `git ls-files` sort 1,12 Mo, `execSync` plafonne à 1 Mo par défaut,
 * ENOBUFS était avalé par `catch { return [] }` et la première garde annonçait
 * « 0 fichiers scannés, 0 violation » — verte sur un dépôt qu'elle n'avait pas lu.
 *
 * Ce test prouve, sur de vrais dépôts git jetables : (1) une violation rougit (exit 1) ;
 * (2) une erreur d'exécution rougit (exit ≠ 0, jamais 0) ; (3) une liste > 1 Mo est lue
 * en entier ; (4) aucune des trois n'a gardé un `catch` qui rend une liste vide.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  execGitDans,
  listerFichiers,
  lireFichierOuNull,
} from "../../../scripts/ci/fichiers-suivis";

// Les marqueurs sont assemblés : ce fichier ne doit pas, lui-même, porter ce que les gardes cherchent.
const CG = ["content", "gen"].join("-");
const IB = ["image", "bank"].join("-");
const QU = ["quali", "opi"].join("");
const RACINE = path.resolve(__dirname, "../../..");
const TSX = path.join(RACINE, "node_modules/.bin/tsx");
const GARDES = {
  [CG]: path.join(RACINE, "scripts", CG, "isolation-check.ts"),
  [IB]: path.join(RACINE, "scripts", IB, "isolation-check.ts"),
  [QU]: path.join(RACINE, "scripts", QU, "isolation-check.ts"),
} as Record<string, string>;

const jetables: string[] = [];
afterAll(() => {
  for (const d of jetables) rmSync(d, { recursive: true, force: true });
});

function depot(fichiers: Record<string, string>): string {
  const d = mkdtempSync(path.join(tmpdir(), "garde-iso-"));
  jetables.push(d);
  execFileSync("git", ["init", "-q"], { cwd: d });
  for (const [f, contenu] of Object.entries(fichiers)) {
    mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
    writeFileSync(path.join(d, f), contenu);
  }
  execFileSync("git", ["add", "-A"], { cwd: d });
  return d;
}

function lancer(garde: string, cwd: string) {
  const script = GARDES[garde];
  if (!script) throw new Error(`garde inconnue : ${garde}`);
  const r = spawnSync(TSX, [script], { cwd, encoding: "utf8", timeout: 120_000 });
  return { code: r.status, sortie: `${r.stdout}${r.stderr}` };
}

describe("fichiers-suivis : échec fermé", () => {
  it("une erreur git (ENOBUFS, dépôt absent…) LÈVE au lieu de rendre une liste vide", () => {
    const enobufs = Object.assign(new Error("spawnSync git ENOBUFS"), { code: "ENOBUFS" });
    expect(() =>
      listerFichiers("all", () => {
        throw enobufs;
      }),
    ).toThrow(/ENOBUFS/);
    expect(() =>
      listerFichiers("staged", () => {
        throw enobufs;
      }),
    ).toThrow(/a échoué/);
  });

  it("une liste « all » vide lève ; une liste « staged » vide est normale", () => {
    expect(() => listerFichiers("all", () => "")).toThrow(/aucun fichier/);
    expect(listerFichiers("staged", () => "")).toEqual([]);
  });

  it("lit une liste de plus de 1 Mo en entier (le plafond par défaut d'execSync)", () => {
    const fichiers: Record<string, string> = {};
    const base = "d".repeat(200);
    for (let i = 0; i < 6000; i++)
      fichiers[`${base}/${String(i).padStart(5, "0")}-${"x".repeat(40)}.txt`] = "";
    const d = depot(fichiers);
    const brut = execFileSync("git", ["ls-files"], {
      cwd: d,
      encoding: "utf8",
      maxBuffer: 1 << 28,
    });
    expect(Buffer.byteLength(brut)).toBeGreaterThan(1024 * 1024);
    expect(listerFichiers("all", execGitDans(d))).toHaveLength(6000);
  }, 60_000);

  it("fichier illisible (autre que ENOENT/EISDIR) lève ; absent rend null", async () => {
    const d = depot({ "a.txt": "x" });
    expect(await lireFichierOuNull(d, "absent.txt", "staged")).toBeNull();
    expect(await lireFichierOuNull(d, ".")).toBeNull();
    await expect(lireFichierOuNull("\0invalide", "a.txt")).rejects.toThrow();
  });
});

describe.each([
  [
    CG,
    "src/lib/intrus.ts",
    `import { x } from "@/server/${CG}/x";
`,
  ],
  [
    IB,
    "src/lib/intrus.ts",
    `import { x } from "@/server/${IB}/x";
`,
  ],
  [
    QU,
    "src/lib/intrus.ts",
    `import { get${"Quali" + "opi"}Config } from "@/lib/x";
`,
  ],
] as const)("garde %s (processus réel, dépôt jetable)", (garde, fichier, contenu) => {
  it("ROUGIT (exit 1) sur une violation, et la nomme", () => {
    const r = lancer(garde, depot({ [fichier]: contenu, "src/ok.ts": "export {};\n" }));
    expect(r.code).toBe(1);
    expect(r.sortie).toContain(fichier);
  }, 130_000);

  it("reste verte (exit 0) sur un dépôt propre, en comptant les fichiers lus", () => {
    // Les exceptions périmées (image-bank/qualiopi) rougissent un dépôt vide : c'est voulu,
    // on ne teste donc la verte que pour la première ; les deux autres prouvent le rouge.
    if (garde !== CG) return;
    const r = lancer(garde, depot({ "src/ok.ts": "export {};\n" }));
    expect(r.code).toBe(0);
    expect(r.sortie).toMatch(/1 fichiers scannés/);
  }, 130_000);

  it("ROUGIT (exit ≠ 0, jamais 0) quand git échoue : hors dépôt", () => {
    const hors = mkdtempSync(path.join(tmpdir(), "garde-iso-hors-"));
    jetables.push(hors);
    const r = lancer(garde, hors);
    expect(r.code).not.toBe(0);
    expect(r.code).not.toBeNull();
    expect(r.sortie).not.toMatch(/OK —/);
  }, 130_000);

  it("ROUGIT quand le dépôt est lisible mais vide (liste vide = garde aveugle)", () => {
    const vide = mkdtempSync(path.join(tmpdir(), "garde-iso-vide-"));
    jetables.push(vide);
    execFileSync("git", ["init", "-q"], { cwd: vide });
    const r = lancer(garde, vide);
    expect(r.code).toBe(2);
  }, 130_000);
});

describe("noms de fichiers non-ASCII", () => {
  it("un intrus nommé avec un accent est LU (git -z), pas ignoré", () => {
    const d = depot({ [`src/lib/intrus-é.ts`]: `import { x } from "@/server/${CG}/x";\n` });
    expect(listerFichiers("all", execGitDans(d))).toContain("src/lib/intrus-é.ts");
    const r = lancer(CG, d);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("intrus-é.ts");
  }, 130_000);

  it("en mode « all », un fichier suivi absent de l'arbre est fatal", async () => {
    const d = depot({ "a.txt": "x" });
    await expect(lireFichierOuNull(d, "absent.txt")).rejects.toThrow();
    expect(await lireFichierOuNull(d, "absent.txt", "staged")).toBeNull();
  });
});

describe("aucune des trois gardes ne ré-avale une erreur de liste", () => {
  it.each(Object.entries(GARDES))("%s : pas d'execSync ni de catch muet", (_nom, fichier) => {
    const src = readFileSync(fichier, "utf8");
    expect(src).not.toMatch(/execSync\(/);
    expect(src).not.toMatch(/catch\s*\{\s*return\s*\[\]/);
    expect(src).toContain("listerFichiers(");
    expect(src).toContain("lireFichierOuNull(");
  });
});
