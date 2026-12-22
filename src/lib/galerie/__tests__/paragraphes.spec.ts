import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";
import { enParagraphes, MOTS_PAR_PARAGRAPHE, phrases } from "../paragraphes";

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
