/** Les gabarits Guide, Question, Comparatif et Sommaire, rendus avec des contenus d'essai (jamais publiés). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageApporteurs } from "../gabarits/Page";
import { entreeParSlug } from "../registre";
import { pageSchema, type PageApporteur } from "../types";
import { DOSSIER, RACINE } from "./essais";

const essai = (slug: string): PageApporteur =>
  pageSchema.parse(
    JSON.parse(readFileSync(join(DOSSIER, "__tests__/essais", `${slug}.json`), "utf8")),
  );

/** Le HTML sans les feuilles écrites dans la page (elles portent les mêmes noms de classes). */
const rendre = async (slug: string, ouvertes: Array<{ slug: string; nom: string }> = []) =>
  renderToStaticMarkup(
    await PageApporteurs({ page: essai(slug), entree: entreeParSlug(slug)!, ouvertes }),
  ).replace(/<style[\s\S]*?<\/style>/g, "");

const GUIDE = "comment-fonctionne-l-apport-d-affaires";
const QUESTION = "siren-apporteur-d-affaires";
const DEFINITION = "apporteur-d-affaires-definition";
const COMPARATIF = "vdi-ou-apporteur-d-affaires";
const SOMMAIRE = "questions-apporteur-d-affaires";

const PAGES: ReadonlyArray<[string, string, string]> = [
  ["Guide", GUIDE, "aa-b1-iti"],
  ["Question", QUESTION, "aa-b1-enigme"],
  ["Définition", DEFINITION, "aa-b1-fiche"],
  ["Comparatif", COMPARATIF, "aa-b1-duel"],
  ["Sommaire", SOMMAIRE, "aa-b1-mosaique"],
];

describe("gabarits du lot 0b1", () => {
  it.each(PAGES)(
    "%s : héros avec bouton et grande scène, illustration en première section, fin de page",
    async (_, slug, dessin) => {
      const html = await rendre(slug);
      const famille = entreeParSlug(slug)!.famille;
      expect(html).toContain(`class="aa aa--${famille}"`);
      expect(html.match(/<h1/g)).toHaveLength(1);
      const hero = html.slice(html.indexOf("aa-hero"), html.indexOf("aa-sec"));
      expect(hero.indexOf('class="aa-btn')).toBeGreaterThan(-1);
      expect(hero.indexOf('class="aa-btn')).toBeLessThan(hero.indexOf("aa-scene-h"));
      expect(hero).not.toContain(dessin);
      expect(html.indexOf("aa-sec-visuel")).toBeLessThan(html.indexOf(dessin));
      expect(html).toContain('data-appel-final=""');
      // Deux gabarits ne se confondent pas : chaque dessin n'est que chez le sien.
      for (const [, , autre] of PAGES) if (autre !== dessin) expect(html).not.toContain(autre);
    },
  );

  it("la feuille des gabarits b1 est posée dans la page", async () => {
    const html = renderToStaticMarkup(
      await PageApporteurs({ page: essai(GUIDE), entree: entreeParSlug(GUIDE)! }),
    );
    expect(html).toContain('data-feuille="/refonte/pages/pages-apporteurs-b1.css"');
  });

  it("Guide : étapes en escalier, deux voies, offre en bandeau", async () => {
    const html = await rendre(GUIDE);
    for (const c of ["aa-b1-escalier", "aa-b1-voies", "aa-b1-offre"]) expect(html).toContain(c);
    expect(html).toContain('href="/fr/journee-ia"');
  });

  it("Question : points en tuiles ; la définition passe en tête", async () => {
    expect(await rendre(QUESTION)).toContain("aa-b1-tuiles");
    const html = await rendre(DEFINITION);
    expect(html.indexOf('id="definition"')).toBeLessThan(html.indexOf('id="pourquoi"'));
  });

  it("Comparatif : un vrai tableau, les deux côtés nommés", async () => {
    const html = await rendre(COMPARATIF);
    expect(html).toContain('class="aa-b1-face" role="table"');
    expect(html.match(/role="row"/g)).toHaveLength(4);
    expect(html).toContain("Vendeur à domicile");
    expect(html).toContain("aa-mention");
  });

  it("Sommaire : sans page ouverte, ni section vide ni lien vers une page fermée", async () => {
    const html = await rendre(SOMMAIRE);
    expect(html).not.toContain('id="toutes"');
    expect(html).not.toContain("/guide/siren-apporteur-d-affaires");
  });

  it("Sommaire : seuls les thèmes qui ont une page ouverte, liés", async () => {
    const html = await rendre(SOMMAIRE, [{ slug: QUESTION, nom: "Le SIREN" }]);
    expect(html).toContain(`href="/fr/devenir-commercial-ia/guide/${QUESTION}"`);
    expect(html).toContain("Le statut</h3>");
    expect(html).not.toContain("Le déroulé</h3>");
  });
});

describe("feuille pages-apporteurs-b1", () => {
  const css = readFileSync(
    join(RACINE, "public/refonte/pages/pages-apporteurs-b1.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");

  it.each(["guide", "question", "comparatif", "sommaire"])("une section pour %s", (famille) => {
    expect(css).toContain(`.p27 .aa--${famille} `);
  });

  it("aucune couleur en dur, toutes les règles sous .p27 .aa", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(|hsla?\(/);
    for (const m of css.matchAll(/(?<=^|[{}])\s*([^{}@]+?)\s*\{/g)) {
      for (const s of m[1]!.split(",")) expect(s.trim()).toMatch(/^\.p27 \.aa\b/);
    }
  });

  it("un tableau large ne sort pas de la page à 320 px (mesuré à l'écran sur quatre colonnes)", () => {
    expect(css).toMatch(/\.p27 \.aa \.aa-table \{\s*table-layout: fixed;/);
    expect(css).toContain("overflow-wrap: anywhere;");
  });
});
