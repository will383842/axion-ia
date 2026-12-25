/**
 * Point 13 du lot H : trois paragraphes de 11 à 25 mots, séparés par une ligne vide, ont été refusés
 * en recette par la règle « un paragraphe dépasse 40 mots ».
 *
 * Ce test suit le texte depuis ce que le navigateur envoie (`\r\n` dans un champ `textarea`) jusqu'à
 * la mesure, par les mêmes fonctions que le produit : lecture du champ, normalisation de l'action de
 * la console, correction de la marque, lecture affichée (`texteAffiche`), `trim` du dossier, découpage
 * de l'affichage (`SectionPersonne`) et de la mesure (`decouperParagraphes`). Aucun appel à un modèle.
 */
import { describe, expect, it } from "vitest";

import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { texteAffiche } from "@/server/equipe/textes/lecture";

import { decouperParagraphes, mesurerPage } from "../mesures";

const P1 = "Je travaille avec des dirigeants de petites entreprises depuis plus de dix ans déjà.";
const P2 =
  "J'aide les équipes à choisir un premier outil d'intelligence artificielle simple, utile, et réellement utilisé chaque semaine.";
const P3 = "Mon rôle : expliquer sans jargon et rester à côté des équipes.";

const mots = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe("un texte en trois paragraphes, du formulaire à la mesure", () => {
  it("les trois paragraphes ont bien 11 à 25 mots", () => {
    for (const p of [P1, P2, P3]) {
      expect(mots(p)).toBeGreaterThanOrEqual(11);
      expect(mots(p)).toBeLessThanOrEqual(25);
    }
  });

  for (const saut of ["\r\n\r\n", "\n\n", "\r\n \r\n", "\n\n\n"]) {
    it(`séparés par ${JSON.stringify(saut)} : la mesure compte trois paragraphes, aucun ne dépasse 40 mots`, () => {
      // Ce que le navigateur envoie, lu comme `txt()` de l'espace apporteur (trim seulement).
      const champ = [P1, P2, P3].join(saut).trim();
      // Écriture en base (categoryAnswers), puis lecture affichée par le dossier.
      const affiche = texteAffiche({} as never, { presentation: champ } as never, "presentation");
      expect(affiche).not.toBeNull();
      const section = corrigerMarque(affiche as string).trim();

      // Même découpage côté affichage (SectionPersonne) et côté mesure.
      const pAffichage = section
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter((p) => p !== "");
      expect(pAffichage).toHaveLength(3);
      expect(decouperParagraphes(section)).toEqual(pAffichage);

      const m = mesurerPage({
        sections: { presentation: section },
        titre: "t",
        meta: "m",
        h1: "h",
        titres: [{ niveau: 1, texte: "h" }],
        reponsesFaq: [],
      } as never);
      const ms = m.sections["presentation"]!.motsParParagraphe;
      expect(ms).toHaveLength(3);
      expect(Math.max(...ms)).toBeLessThanOrEqual(25);
    });
  }
});
