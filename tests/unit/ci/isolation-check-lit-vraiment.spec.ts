/**
 * La garde d'isolation content-gen annonçait « OK — 0 fichiers scannés » : la sortie de
 * `git ls-files` dépassait le tampon par défaut et l'erreur était avalée (liste vide = vert).
 * On la lance dans de petits dépôts jetables : zéro fichier lu ou erreur = ROUGE.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = path.join(process.cwd(), "scripts/content-gen/isolation-check.ts");
const TSX = path.join(process.cwd(), "node_modules/.bin/tsx");
const dossiers: string[] = [];
/** En deux morceaux : écrit d'une pièce, la garde prendrait les exemples ci-dessous pour des imports. */
const DOMAINE = ["content", "gen"].join("-");

function depot(fichiers: Record<string, string>, git = true): string {
  const racine = mkdtempSync(path.join(tmpdir(), "iso-"));
  dossiers.push(racine);
  for (const [nom, contenu] of Object.entries(fichiers)) {
    mkdirSync(path.dirname(path.join(racine, nom)), { recursive: true });
    writeFileSync(path.join(racine, nom), contenu);
  }
  if (git) {
    execFileSync("git", ["init", "-q"], { cwd: racine });
    execFileSync("git", ["add", "-A"], { cwd: racine });
  }
  return racine;
}

function garde(cwd: string): { code: number | null; sortie: string } {
  const r = spawnSync(TSX, [SCRIPT], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(cwd) },
  });
  return { code: r.status, sortie: `${r.stdout}${r.stderr}` };
}

afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("content-gen:isolation-check lit vraiment", () => {
  it("zéro fichier lu : rouge", () => {
    expect(garde(depot({})).code).not.toBe(0);
  });

  it("liste des fichiers impossible (pas un dépôt git) : rouge, avec la cause", () => {
    const r = garde(depot({ "a.ts": "x" }, false));
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("not a git repository");
  });

  it("un fichier suivi illisible : rouge, et nommé", () => {
    const racine = depot({ "a.ts": "x", "perdu.ts": "y" });
    rmSync(path.join(racine, "perdu.ts"));
    mkdirSync(path.join(racine, "perdu.ts"));
    const r = garde(racine);
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("perdu.ts");
  });

  it(
    "plus d'un mégaoctet de chemins : tout est lu, la faute est trouvée",
    { timeout: 60_000 },
    () => {
      const fichiers: Record<string, string> = { "zz-fautif.ts": 'import "content-gen";' };
      for (let i = 0; i < 6000; i++) fichiers[`${"d".repeat(180)}/${i}.ts`] = "";
      const r = garde(depot(fichiers));
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("zz-fautif.ts");
    },
  );

  it.each([
    ["import dynamique", `const m = await import(\n  "@/server/${DOMAINE}/x"\n);`],
    ["import de type", `type M = import(\n  "@/server/${DOMAINE}/x"\n).M;`],
    ["require", `const m = require(\n  "../${DOMAINE}/x"\n);`],
    ["from à la ligne", `export { x } from\n  "@/server/${DOMAINE}/x";`],
  ])("%s coupé sur deux lignes : vu", (_n, code) => {
    const r = garde(depot({ "coupe.ts": code }));
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("coupe.ts");
  });

  it("une simple mention (commentaire, adresse de la console) ne rougit pas", () => {
    const cite = '// voir content-gen\nconst url = "/admin/content-gen/pilotage";\n';
    expect(garde(depot({ "cite.ts": cite })).code).toBe(0);
  });

  it("adaptateur du pilotage SEO : seuls les relais `axion-*` passent, pas tout le dossier", () => {
    const dossier = "src/server/seo-pilotage/adaptateur";
    const relais = `export * from "@/server/${DOMAINE}/x";\n`;
    const seul = { "a.ts": "x", [`${dossier}/axion-server-x.ts`]: relais };
    expect(garde(depot(seul)).code).toBe(0);
    const r = garde(depot({ [`${dossier}/detour.ts`]: relais }));
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("detour.ts");
  });

  it("un chemin accentué est lu, pas pris pour illisible", () => {
    const r = garde(depot({ "protège.ts": "x" }));
    expect(r.code).toBe(0);
  });
});
