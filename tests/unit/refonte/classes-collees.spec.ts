/**
 * Classes collées (24/12/2026) : `avm-hero${cal ? "avm-hero--cal" : ""}` rend « avm-heroavm-hero--cal », classe qui
 * n'existe pas ; le style est perdu sans aucune erreur. L'espace se met AVANT `${` : placé au début de la chaîne
 * (`${cal ? " avm-hero--cal" : ""}`), `prettier-plugin-tailwindcss` le retire à l'enregistrement.
 *
 * Lecture du TEXTE des fichiers : aucune page ni composant n'est importé. Un suffixe voulu (`carte--${…}`) finit par
 * un tiret et n'est pas signalé. Limite : seuls les attributs `className={…}` sont lus, pas les variables.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(__dirname, "../../..");

/** Fautes connues, laissées en place : dossier `equipe`, hors du périmètre de ce lot. À retirer une fois corrigées. */
const FAUTES_LAISSEES: readonly string[] = [
  // `etapes` + `etapes-n` : grille des étapes au-delà de trois.
  "src/components/equipe/MethodeCollaborateur.tsx",
  // `vif` + `v2` : la feuille attend `.vif.v2`, la page rend « vifv2 ».
  "src/components/equipe/SectionPersonne.tsx",
];

/** Contenu entre l'accolade ouvrante placée en `debut` et sa fermante. */
function entreAccolades(texte: string, debut: number): string {
  let profondeur = 0;
  for (let i = debut; i < texte.length; i += 1) {
    if (texte[i] === "{") profondeur += 1;
    else if (texte[i] === "}" && --profondeur === 0) return texte.slice(debut + 1, i);
  }
  return texte.slice(debut + 1);
}

/** Lignes (à partir de 1) où un `className` colle deux classes. */
function classesCollees(texte: string): number[] {
  const lignes = new Set<number>();
  for (const attribut of texte.matchAll(/className=\{/g)) {
    const debut = attribut.index + attribut[0].length - 1;
    const valeur = entreAccolades(texte, debut);
    // Fin de mot (ou fin d'une expression précédente) directement suivie de `${`.
    for (const colle of valeur.matchAll(/[\w\])}%]\$\{/g)) {
      const expression = entreAccolades(valeur, colle.index + 2);
      if (!/(?:\?|:|&&|\|\|)\s*["'`][A-Za-z]/.test(expression)) continue;
      lignes.add(texte.slice(0, debut + 1 + colle.index).split("\n").length);
    }
  }
  return [...lignes];
}

const fichiers = ["src/app", "src/components"].flatMap((dossier) =>
  readdirSync(join(RACINE, dossier), { recursive: true, encoding: "utf8" })
    .map((f) => `${dossier}/${f.replaceAll("\\", "/")}`)
    .filter((f) => f.endsWith(".tsx") && !/\.(spec|test)\.tsx$/.test(f)),
);

describe("classes collées sans espace", () => {
  it("aucun className ne colle deux classes", () => {
    expect(fichiers.length).toBeGreaterThan(500);
    const fautes = fichiers
      .filter((f) => !FAUTES_LAISSEES.includes(f))
      .flatMap((f) =>
        classesCollees(readFileSync(join(RACINE, f), "utf8")).map((ligne) => `${f}:${ligne}`),
      );
    expect(fautes).toEqual([]);
  });

  it.each([
    'className={`hero${cal ? "hero--cal" : ""}`}',
    'className={`clap${montant ? "" : "clap--texte"}`}',
    'className={`sh ${nav ? "a" : "b"}${large ? "large" : ""}`}',
    'className={`hero${\n  cal\n    ? "hero--cal"\n    : ""\n}`}',
  ])("signale %s", (code) => {
    expect(classesCollees(code)).toHaveLength(1);
  });

  it.each([
    'className={`hero ${cal ? "hero--cal" : ""}`}',
    'className={`carte--${i === 0 ? "a" : "b"}`}',
    "className={`pic${ton ? ` pic--${ton}` : ''}`}",
    'className={`fiche${masquee ? "\\x20dbl" : ""}`}',
    'aria-label={`${n} action${n > 1 ? "s" : ""}`}',
  ])("laisse passer %s", (code) => {
    expect(classesCollees(code)).toEqual([]);
  });
});
