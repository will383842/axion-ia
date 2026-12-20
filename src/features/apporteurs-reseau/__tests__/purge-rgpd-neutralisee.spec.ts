// Test d'architecture : aucune purge de données de personnes. Ni la lecture de l'interrupteur, ni le
// comptage à blanc ne peuvent atteindre une suppression ou une écriture de données.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..");
const FICHIERS = ["purge-rgpd.ts", "purge-rgpd-etape.ts"];

const RACINE_SRC = join(__dirname, "..", "..", "..");
const ECRITURE =
  /\.(delete|deleteMany|update|updateMany|create|upsert)\s*\(|\$executeRaw|\$queryRaw|\$transaction/;
// Liste blanche : les seuls modules que la purge peut importer, tels quels (non suivis plus loin).
const LISTE_BLANCHE = new Set([
  "lib/prisma",
  "features/apporteurs-reseau/alerte-interne",
  "features/apporteurs-reseau/purge-rgpd-regles",
  "features/apporteurs-reseau/signaler",
  "features/apporteurs-reseau/purge-rgpd",
]);

type Lecteur = (cheminSansExtension: string) => { chemin: string; code: string } | null;

function lecteurDisque(base: string): string | null {
  for (const c of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
    try {
      readFileSync(c, "utf8");
      return c;
    } catch {
      /* suivant */
    }
  }
  return null;
}

/** Suit les imports `./` et `@/` de façon transitive ; rend les fautes (écriture ou module hors liste). */
export function fautesTransitives(departs: string[], lire: Lecteur): string[] {
  const fautes: string[] = [];
  const vus = new Set<string>();
  const pile = departs.map((d) => ({ chemin: d, via: d }));
  while (pile.length > 0) {
    const { chemin, via } = pile.pop()!;
    if (vus.has(chemin)) continue;
    vus.add(chemin);
    const lu = lire(chemin);
    if (!lu) continue;
    const code = sansCommentaires(lu.code);
    if (ECRITURE.test(code)) fautes.push(`${chemin} (via ${via}) : écriture`);
    const re = /(?:from|import\()\s*["']((?:\.{1,2}\/|@\/)[^"']*)["']/g;
    for (const m of code.matchAll(re)) {
      const spec = m[1]!;
      const abs = spec.startsWith("@/")
        ? join(RACINE_SRC, spec.slice(2))
        : join(dirname(lu.chemin), spec);
      const rel = abs.slice(RACINE_SRC.length + 1).replace(/\\/g, "/");
      if (LISTE_BLANCHE.has(rel)) continue;
      fautes.push(`${rel} (importé par ${chemin}) : hors liste blanche`);
      pile.push({ chemin: rel, via: chemin });
    }
  }
  return fautes;
}

function sansCommentaires(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("la purge RGPD des apporteurs est neutralisée", () => {
  for (const f of FICHIERS) {
    const code = sansCommentaires(readFileSync(join(RACINE, f), "utf8"));
    it(`${f} : aucun delete, deleteMany, update, create ni SQL brut`, () => {
      expect(code).not.toMatch(/\.(delete|deleteMany|update|updateMany|create|upsert)\s*\(/);
      expect(code).not.toMatch(/\$executeRaw|\$queryRaw|\$transaction/);
    });
  }
  it("purge-rgpd.ts : la lecture de l'interrupteur rend toujours null, sans lire l'environnement", () => {
    const code = sansCommentaires(readFileSync(join(RACINE, "purge-rgpd.ts"), "utf8"));
    const i = code.indexOf("export function modePurgeRgpd");
    const corps = code.slice(i, code.indexOf("}", i));
    expect(corps).toContain("return null");
    expect(corps).not.toContain("process.env");
  });
  it("purge-rgpd.ts : aucune fonction d'effacement ne subsiste", () => {
    const code = readFileSync(join(RACINE, "purge-rgpd.ts"), "utf8");
    expect(code).not.toContain("purgerUnApporteur");
    expect(code).not.toContain("retirerPageEquipeDeLApporteur");
  });
  it("aucun import transitif hors liste blanche ni écriture", () => {
    const lire: Lecteur = (c) => {
      const abs = lecteurDisque(c.startsWith("/") ? c : join(RACINE_SRC, c));
      return abs ? { chemin: abs, code: readFileSync(abs, "utf8") } : null;
    };
    const departs = FICHIERS.map((f) => join(RACINE, f.replace(/\.ts$/, "")));
    expect(fautesTransitives(departs, lire)).toEqual([]);
  });
  it("un faux intermédiaire (ré-export) qui mène à une écriture fait rougir le suivi", () => {
    const faux: Record<string, string> = {
      "features/apporteurs-reseau/purge-rgpd": 'export * from "./index-faux";',
      "features/apporteurs-reseau/index-faux": 'export { x } from "./efface-faux";',
      "features/apporteurs-reseau/efface-faux":
        "export const x = () => db.personne.deleteMany({});",
    };
    const lire: Lecteur = (c) => {
      const rel = c.startsWith("/") ? c.slice(RACINE_SRC.length + 1) : c;
      const code = faux[rel];
      return code === undefined ? null : { chemin: join(RACINE_SRC, `${rel}.ts`), code };
    };
    const fautes = fautesTransitives([join(RACINE, "purge-rgpd")], lire);
    expect(fautes.some((f) => f.includes("efface-faux") && f.includes("écriture"))).toBe(true);
    expect(fautes.some((f) => f.includes("index-faux") && f.includes("hors liste blanche"))).toBe(
      true,
    );
  });
});
