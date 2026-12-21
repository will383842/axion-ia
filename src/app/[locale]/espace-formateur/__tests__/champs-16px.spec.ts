/**
 * Clé allumée, tout champ de saisie affiché sous `.ef-mn` fait 16 px (sinon l'iPhone zoome au toucher).
 * Les cases à cocher, boutons radio, champs cachés et fichiers sont exclus.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINES = ["src/components/espace-formateur", "src/app/[locale]/espace-formateur"];
const EXCLUS_TYPES = /type=["'](hidden|checkbox|radio|file)["']/;
// Hors `.ef-mn` : porte de connexion (16 px par `text-base`) et dossier (feuille A, `.efa` couvre champ et bouton).
const HORS_EFMN = [
  /FormateurLoginForm\.tsx$/,
  /[/\\]dossier[/\\]page\.tsx$/,
  /[/\\]connexion[/\\]/,
];

function fichiers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(p);
    return /\.tsx$/.test(e.name) && !/\.spec\.tsx$/.test(e.name) ? [p] : [];
  });
}

describe("champs de saisie sous .ef-mn", () => {
  const fautifs: string[] = [];
  for (const f of RACINES.flatMap(fichiers)) {
    if (HORS_EFMN.some((r) => r.test(f))) continue;
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/<(input|textarea|select)\b[^>]*?(?:=>[^>]*?)*\/?>/gs)) {
      // Balise ouvrante complète : on prend jusqu'à la fin du bloc d'attributs (chevrons des `=>` tolérés).
      const debut = m.index ?? 0;
      const bloc = src.slice(debut, debut + 900).split(/\n\s*\/?>\s*\n|\/>/)[0] ?? "";
      if (EXCLUS_TYPES.test(bloc)) continue;
      if (!/efb-champ|efb-zone|\{inputCls\}|\$\{CHAMP\}/.test(bloc))
        fautifs.push(`${f}:${src.slice(0, debut).split("\n").length}`);
    }
  }
  it("les constantes de classe partagées portent efb-champ", () => {
    const d = "src/components/espace-formateur/";
    expect(readFileSync(d + "SeanceEditor.tsx", "utf8")).toMatch(
      /const inputCls = "[^"]*efb-champ/,
    );
    expect(readFileSync(d + "EvaluationFinaleFormateur.tsx", "utf8")).toMatch(
      /const CHAMP = "[^"]*efb-champ/,
    );
  });
  it("aucun input / textarea / select de saisie sans efb-champ ou efb-zone", () => {
    expect(fautifs).toEqual([]);
  });
});
