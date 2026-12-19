import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Poids : les fiches de support se fabriquent sur le serveur. Aucune page, aucune mise en page ni aucun fichier
 * `"use client"` n'importe `@react-pdf/renderer` ni `fiche-prospect-pdf`, et seule la route PDF des fiches
 * importe le gabarit. Les textes des fiches n'importent pas non plus de rendu.
 */
const SRC = resolve(__dirname, "../../../src");
function fichiers(d: string, s: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    const c = join(d, n);
    if (statSync(c).isDirectory()) fichiers(c, s);
    else if (/\.(?:tsx?)$/.test(n) && !/\.spec\./.test(n)) s.push(c);
  }
  return s;
}
const court = (f: string) => f.replace(/\\/g, "/").replace(/^.*\/src\//, "src/");

describe("le PDF des fiches reste hors des pages", () => {
  const motif = /@react-pdf\/renderer|fiche-prospect-pdf|fiche-pdf-primitives|supports\/rendu\//;
  it("aucun page.tsx, layout.tsx ni fichier client ne l'importe", () => {
    const fautifs = fichiers(SRC).filter((f) => {
      const t = readFileSync(f, "utf8");
      const page = /[\\/](?:page|layout)\.tsx$/.test(f);
      const client = /^\s*["']use client["']/m.test(t.slice(0, 400));
      return (page || client) && motif.test(t);
    });
    expect(fautifs.map(court)).toEqual([]);
  });
  it("seuls la route PDF des fiches et les générateurs PDF serveur importent fiche-prospect-pdf", () => {
    const importeurs = fichiers(SRC).filter((f) =>
      /from\s+["'][^"']*fiche-prospect-pdf["']/.test(readFileSync(f, "utf8")),
    );
    expect(importeurs.map(court)).toEqual([
      "src/app/apporteur/dossier/[id]/[jeton]/supports/fiche/[cle]/pdf/route.ts",
      // L'affiche Journée IA (recto-verso, au nom de l'apporteur) et la fiche Loi IA neutre réutilisent le
      // gabarit ; ce sont des générateurs serveur, hors page. S11 et les pages sur mesure (`rendu/`) importent
      // les briques de `fiche-pdf-primitives`, pas le gabarit.
      "src/features/apporteurs-reseau/supports/affiche-journee-ia-pdf.tsx",
      "src/features/apporteurs-reseau/supports/fiche-loi-ia-neutre-pdf.tsx",
      // La fiche « Transformer votre structure avec l'IA » (une page) réutilise ce gabarit (logo, tailles de page).
      "src/features/apporteurs-reseau/supports/fiche-transformer-structure-pdf.tsx",
      // Les fiches jointes à l'e-mail du questionnaire : rendu serveur (action admin), hors page.
      "src/features/questionnaire-preaudit/fiches-jointes.ts",
    ]);
  });
  it("le catalogue, les textes et le modèle n'importent aucun rendu PDF", () => {
    const dossier = join(SRC, "features/apporteurs-reseau/supports");
    const purs = fichiers(dossier).filter(
      (f) =>
        !/(?:fiche-prospect|fiche-pdf-primitives|aide-memoire|fiche-loi-ia-neutre|fiche-transformer-structure|affiche-journee-ia)(?:-pdf)?\.tsx$/.test(
          f,
        ) && !/[\\/]rendu[\\/][^\\/]+\.tsx$/.test(f),
    );
    const fautifs = purs.filter((f) => /@react-pdf\/renderer|qrcode/.test(readFileSync(f, "utf8")));
    expect(fautifs.map(court)).toEqual([]);
  });
  it("aucune adresse « /c/ » en dur sous src/app/apporteur", () => {
    const fautifs = fichiers(join(SRC, "app/apporteur")).filter((f) =>
      /["'`]\/c\//.test(readFileSync(f, "utf8")),
    );
    expect(fautifs.map(court)).toEqual([]);
  });
});
