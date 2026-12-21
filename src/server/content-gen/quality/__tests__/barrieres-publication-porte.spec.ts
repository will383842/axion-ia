import { describe, expect, it } from "vitest";
import { REGLAGES_PAR_DEFAUT } from "../../porte-qualite/reglages";
import { mots } from "../../porte-qualite/__tests__/fixtures";
import { evaluerBarrieresRelecture, type EntreeBarrieres } from "../barrieres-publication";

const META_DESC =
  "Ce que change la nouvelle règle européenne pour une PME : les obligations, les délais et les premiers gestes à adopter dès ce trimestre.";
const APPORT_A =
  "<p>Exemple type : une PME de 30 salariés prépare une charte d'usage de l'IA et gagne 6 heures par semaine.</p>";
const APPORT_C = `<p>${mots(20)} Le code du travail impose à l'employeur de consulter le CSE avant d'introduire un outil de ce type dans l'organisation du travail.</p>`;
const SOURCES =
  '<h2>Sources</h2><ul><li><a href="https://www.insee.fr/fr/statistiques/1">Insee</a></li><li><a href="https://www.economie.gouv.fr/dge">DGE</a></li></ul>';

function corps(apports: string): string {
  return [
    `<p>${mots(30)}</p>`,
    `<h2>Ce que dit la règle</h2><p>${mots(110)}</p>`,
    `<h2>Ce que ça change pour vous</h2><p>${mots(110)}</p>${apports}`,
    `<h2>Notre recommandation</h2><p>${mots(110)}</p>`,
    SOURCES,
  ].join("\n");
}

const porte: NonNullable<EntreeBarrieres["porte"]> = {
  reglages: REGLAGES_PAR_DEFAUT,
  entreeJob: null,
  catalogue: [],
  maintenant: new Date("2026-12-21T10:00:00Z"),
  env: {},
};

function entree(apports: string, type: string, avecPorte: boolean): EntreeBarrieres {
  const output = {
    title: "Ce que change la règle européenne pour les PME",
    metaTitle: "IA en PME : ce que change la règle européenne",
    metaDescription: META_DESC,
    directAnswer: mots(48),
    bodyHtml: corps(apports),
    faq: [],
    wordCount: 1000,
    kbEntryIds: ["kb-1"],
    plannedH2Count: 3,
  } as unknown as EntreeBarrieres["output"];
  return {
    contentType: type,
    corpus: new Map(),
    ancreVille: false,
    output,
    ...(avecPorte ? { porte } : {}),
  };
}

const porteQualite = (e: EntreeBarrieres) =>
  evaluerBarrieresRelecture(e).filter((b) => b.code === "porte-qualite");

describe("barrière « porte-qualite »", () => {
  it("sans `porte` : aucune barrière (drapeau éteint)", () => {
    expect(porteQualite(entree("", "blog_from_rss", false))).toEqual([]);
  });

  it("actualité sans apport : barrière dont le libellé commence par « Retenue par la porte qualité : B07 »", () => {
    const [b] = porteQualite(entree("", "blog_from_rss", true));
    expect(b).toBeDefined();
    expect(b!.libelle.startsWith("Retenue par la porte qualité : B07")).toBe(true);
    expect((b!.detail as { ids: string[] }).ids).toContain("B07");
  });

  it("autre type que l'actualité : hors périmètre, aucune barrière", () => {
    expect(porteQualite(entree("", "blog_article", true))).toEqual([]);
  });

  it("actualité conforme : aucune barrière", () => {
    expect(porteQualite(entree(APPORT_A + APPORT_C, "blog_from_rss", true))).toEqual([]);
  });
});
