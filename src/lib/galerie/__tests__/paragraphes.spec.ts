import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import {
  chapeau,
  enParagraphes,
  estDependante,
  MOTS_EN_TETE,
  MOTS_PAR_PARAGRAPHE,
  phrases,
} from "../paragraphes";

const mots = (t: string) => t.split(/\s+/).filter(Boolean).length;
const normal = (t: string) => t.replace(/\s+/g, " ").trim();

const DESCRIPTIONS = [
  ...Object.values(TEXTES_PHOTOS_FONDATEUR).map((t) => t.description),
  ...["banque-transfo-2026-12", "banque-archi-2026-12", "williams"].flatMap((lot) =>
    (
      JSON.parse(readFileSync(`docs/image-bank/${lot}/fiches.json`, "utf8")) as Array<{
        fiche: { description: string };
      }>
    ).map((f) => f.fiche.description),
  ),
];

describe("enParagraphes", () => {
  it("vraies descriptions : aucun mot perdu, ajouté ou déplacé, 40 mots au plus par paragraphe", () => {
    expect(DESCRIPTIONS.length).toBeGreaterThan(40);
    for (const d of DESCRIPTIONS) {
      const p = enParagraphes(d);
      expect(normal(p.join(" "))).toBe(normal(d));
      if (mots(d) > MOTS_PAR_PARAGRAPHE) expect(p.length, d.slice(0, 40)).toBeGreaterThan(1);
      for (const x of p) {
        if (mots(x) > MOTS_PAR_PARAGRAPHE) expect(phrases(x), x).toHaveLength(1);
      }
    }
  });
  it("ne coupe ni « Axion-IA.com », ni une abréviation, ni après un guillemet fermant oublié", () => {
    expect(
      phrases("Avec Axion-IA.com, on regarde. M. Dupont relit. Il dit « Oui ! » Puis signe."),
    ).toEqual([
      "Avec Axion-IA.com, on regarde.",
      "M. Dupont relit.",
      "Il dit « Oui ! »",
      "Puis signe.",
    ]);
  });
  it("respecte les retours à la ligne et rend [] sans texte", () => {
    expect(enParagraphes("Un.\n\nDeux.")).toEqual(["Un.", "Deux."]);
    expect(enParagraphes(null)).toEqual([]);
    expect(enParagraphes("  ")).toEqual([]);
  });
});

describe("chapeau : ce qui ouvre la page, et une suite qui se lit seule", () => {
  const FICHES = [
    "banque-2026-12",
    "banque-archi-2026-12",
    "banque-services-2026-12",
    "banque-transfo-2026-12",
    "propositions-essai",
  ].flatMap(
    (lot) =>
      JSON.parse(
        readFileSync(
          `docs/image-bank/${lot}/${lot === "propositions-essai" ? "fiches-validees" : "fiches"}.json`,
          "utf8",
        ),
      ) as Array<{ slug: string; fiche: { aiSummary: string; description: string } }>,
  );

  it("les 302 résumés réécrits tiennent entiers sous le titre : aucune deuxième phrase orpheline", () => {
    expect(FICHES.length).toBeGreaterThanOrEqual(302);
    for (const { slug, fiche } of FICHES)
      expect(chapeau(fiche.aiSummary), slug).toEqual({ tete: fiche.aiSummary.trim(), suite: "" });
  });
  it("photos du fondateur : la suite nomme son sujet, et aucun mot n'est perdu", () => {
    for (const [slug, t] of Object.entries(TEXTES_PHOTOS_FONDATEUR)) {
      const { tete, suite } = chapeau(t.description, t.caption);
      expect(tete, slug).toBe(phrases(t.description)[0]);
      expect(suite, slug).not.toBe("");
      expect(estDependante(suite), slug).toBe(false);
      expect(`${tete} ${suite}`, slug).toBe(t.description);
    }
  });
  it.each([
    "Il relit.",
    "Elle garde la main.",
    "Axion-IA.com le met en place sur mesure.",
    "Axion-IA l'installe.",
    "Vous le contrôlez.",
    "Sa mise en place est suivie.",
    "Devant lui, une tasse.",
    "Face à lui, un écran.",
    "C'est une pause.",
  ])("dépend de la phrase d'avant : %s", (p) => expect(estDependante(p)).toBe(true));
  it.each([
    "Ce visuel présente un atelier.",
    "Une personne relit.",
    "Illustration d'un devis.",
    "Axion-IA.com forme vos équipes.",
    "Vous validez les montants.",
    "Sage décision.",
  ])("se lit seule : %s", (p) => expect(estDependante(p)).toBe(false));

  const LONGUE =
    "Un brouillon de devis peut être préparé par l'IA à partir de vos anciens modèles et de vos notes de visite.";
  it("texte long : la phrase qui dépend de la première reste avec elle, la suite garde ses retours", () => {
    const suite =
      "L'atelier est calme.\nLa lumière vient de la gauche, sur un long plan de travail.";
    expect(chapeau(`${LONGUE} Axion-IA.com le met en place. ${suite}`)).toEqual({
      tete: `${LONGUE} Axion-IA.com le met en place.`,
      suite,
    });
  });
  it("trop de phrases liées : la légende ouvre la page, le texte reste entier plus bas", () => {
    const texte = `${LONGUE} Il part de vos prix. Il reprend vos formules habituelles, et vous le relisez avant l'envoi.`;
    expect(chapeau(texte, "Un devis sur une table.")).toEqual({
      tete: "Un devis sur une table.",
      suite: texte,
    });
    expect(chapeau(texte).tete).toBe(texte);
    expect(MOTS_EN_TETE).toBeLessThanOrEqual(MOTS_PAR_PARAGRAPHE);
  });
});
