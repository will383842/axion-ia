/**
 * Garde HREFLANG : les `alternates` (canonical, hreflang) se calculent dans `src/lib/seo.ts`
 * (`buildProductMetadata`, qui lit `routing.pathnames`). Deux cliquets, listes gelées :
 *  1. aucun NOUVEAU fichier n'écrit `canonical` / `languages` dans un bloc `alternates` ;
 *  2. `/appel` ne recopie plus à la main le couple FR/EN que `routing.pathnames` fournit déjà.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

/** Écritures à la main existantes et voulues (ne PAS allonger sans raison écrite dans la PR). */
const CONNUS = [
  "src/app/[locale]/diagnostic/page.tsx",
  "src/app/[locale]/galerie/[slug]/page.tsx",
  "src/app/[locale]/galerie/page.tsx",
  "src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/meta-2027.ts",
  "src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/meta-2027.ts",
  "src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/page.tsx",
  "src/app/[locale]/simulateur/page.tsx",
  "src/app/tour-france-ia/_v2027/meta-2027.ts",
  "src/app/tour-france-ia/conditions-generales/page.tsx",
  "src/app/tour-france-ia/page.tsx",
  "src/lib/equipe/image-partage.ts",
  "src/lib/seo/coaching-canonical.ts",
];

function fichiers(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((e) => {
    const chemin = `${dossier}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(chemin);
    return /\.tsx?$/.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });
}

const sansCommentaires = (s: string): string =>
  s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** Contenu des blocs `alternates: { … }` (accolades équilibrées). */
export function blocsAlternates(source: string): string[] {
  const src = sansCommentaires(source);
  const blocs: string[] = [];
  for (const m of src.matchAll(/\balternates\s*:\s*\{/g)) {
    let profondeur = 1;
    let i = m.index + m[0].length;
    const debut = i;
    for (; i < src.length && profondeur > 0; i += 1) {
      if (src[i] === "{") profondeur += 1;
      else if (src[i] === "}") profondeur -= 1;
    }
    blocs.push(src.slice(debut, i - 1));
  }
  return blocs;
}

const ecritALaMain = (source: string): boolean =>
  blocsAlternates(source).some((b) => /\b(canonical|languages)\b\s*[:,}]/.test(b));

describe("garde HREFLANG — alternates écrits à la main hors seo.ts", () => {
  it("le détecteur voit une écriture à la main, et pas l'entrée de buildProductMetadata", () => {
    expect(ecritALaMain('x = { alternates: { canonical: "/fr/a" } };')).toBe(true);
    expect(ecritALaMain("x = { alternates: { ...m.alternates, languages: { fr: u } } };")).toBe(
      true,
    );
    expect(ecritALaMain('x = { alternates: { fr: "/a", en: "/b" } };')).toBe(false);
  });

  it("aucun nouveau fichier n'écrit canonical ou hreflang à la main", () => {
    const trouves = [...fichiers("src/app"), ...fichiers("src/lib")]
      .map((f) => relative(RACINE, join(RACINE, f)))
      .filter((f) => f !== "src/lib/seo.ts" && !/sitemap/.test(f))
      .filter((f) => ecritALaMain(readFileSync(join(RACINE, f), "utf8")))
      .sort();
    expect(trouves).toEqual([...CONNUS].sort());
  });

  it.each(["src/app/[locale]/appel/page.tsx", "src/app/[locale]/appel/_v2027/meta-2027.ts"])(
    "%s ne passe pas d'alternates : routing.pathnames les fournit",
    (f) => {
      expect(blocsAlternates(readFileSync(join(RACINE, f), "utf8"))).toEqual([]);
    },
  );
});
