/**
 * Compléments au détachement d'étiquette : comparaison inverse, casse et espaces de bord, pages à
 * purger d'un article dont seule l'étiquette est détachée.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  type ArticleAvecEtiquettes,
  type Etiquette,
  ajouterDetachements,
  etatDesEtiquettes,
} from "./etiquettes";
import { estModifie, listeAPurger } from "./urls-a-purger";

const NOM = "financement formation";
const SLUG = "formation-ia-gonesse";
const article = (etiquettes: Etiquette[]): ArticleAvecEtiquettes => ({
  id: "a",
  translations: [{ id: "tr-a", locale: "fr", slug: SLUG }],
  etiquettes,
});
const etats = (etiquettes: Etiquette[]) =>
  etatDesEtiquettes(
    { [SLUG]: [NOM] },
    [article(etiquettes)],
    [NOM, ...etiquettes.map((e) => e.nom)],
    null,
  );

describe("étiquettes au nom proche : ni détachées ni proposées", () => {
  it.each([
    ["contenu dans le nom cherché", "formation"],
    ["contenu dans le nom cherché", "financement"],
    ["contenant le nom cherché", "financement formation IA"],
    ["contenant le nom cherché", "aide au financement formation"],
  ])("nom en base %s (« %s »)", (_cas, nom) => {
    const e = etats([{ id: "t9", nom }]);
    expect(e[0]!.etat).toBe("deja-detachee");
    expect(e[0]!.liens).toEqual([]);
    expect(ajouterDetachements(null, "a", e)).toBeNull();
  });
});

describe("casse et espaces de bord", () => {
  // Comportement constaté, et voulu à ce jour : le nom est comparé sans la casse ni les espaces de
  // bord. « Financement Formation » est donc la même étiquette que « financement formation ». Ce test
  // le fige : le changer doit être une décision, pas un effet de bord.
  it.each(["Financement Formation", "FINANCEMENT FORMATION", "  financement formation  "])(
    "« %s » est traitée comme « financement formation »",
    (nom) => {
      const e = etats([{ id: "t1", nom }]);
      expect(e[0]!.etat).toBe("a-detacher");
      // Le nom sauvegardé reste celui de la base, non normalisé.
      expect(e[0]!.liens).toEqual([{ id: "t1", nom }]);
    },
  );
});

describe("URL à purger : article dont seule l'étiquette est détachée", () => {
  it("sa proposition, sans aucun texte modifié, compte comme une modification", () => {
    const p = ajouterDetachements(null, "a", etats([{ id: "t1", nom: NOM }]));
    expect(p!.apres).toEqual({ "etiquette:t1": null });
    expect(estModifie(p)).toBe(true);
  });

  // La boucle des articles n'existe que dans le script, qui ouvre une base à l'import : on lit sa
  // source.
  const script = readFileSync(
    resolve(process.cwd(), "scripts/content-gen/retrait-mentions-financement.ts"),
    "utf8",
  );
  const boucle = script.slice(
    script.indexOf("for (const a of articles)"),
    script.indexOf("for (const f of"),
  );

  it("le script ajoute les détachements à la proposition de chaque article", () => {
    expect(boucle).toMatch(/ajouterDetachements\(x,\s*a\.id,\s*etiquettes\)/);
    expect(script).toMatch(/const proposition = completer\(r\.proposition\);/);
  });

  it("le script purge toutes les traductions de l'article modifié", () => {
    expect(boucle).toMatch(
      /if \(estModifie\(finale\)\)\s*for \(const t of a\.translations\) urls\.push\(`\/\$\{t\.locale\}\/blog\/\$\{t\.slug\}`\);/,
    );
    expect(script).toMatch(/urls: listeAPurger\(urls\)/);
    expect(script).toMatch(/fs\.writeFileSync\(o\.urls, `\$\{urls\.join\("\\n"\)\}\\n`\)/);
  });

  it("la liste finale garde les pages de l'article, sans doublon", () => {
    const pages = [`/fr/blog/${SLUG}`, "/en/blog/ai-training-gonesse"];
    expect(listeAPurger([...pages, ...pages])).toEqual([...pages].sort());
  });
});
