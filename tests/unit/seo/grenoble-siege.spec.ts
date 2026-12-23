/**
 * Grenoble est le siège (décision de Will) : citable, jamais cachée ni seule zone d'action, toujours
 * avec « partout en France ».
 */
import { describe, expect, it } from "vitest";

import { estTextePropre, estLieuPropre } from "@/lib/equipe/regles";
import { metaBesoinVilleV3, metaSeoV3, titreSeoV3 } from "@/lib/equipe/titre-meta-v3";
import { grenobleSeule } from "@/lib/grenoble-siege";
import { validerModele } from "@/features/apporteurs-reseau/modeles-emails";

const SEULE = "Notre siège est à Grenoble.";
const AVEC = "Notre siège est à Grenoble et nous intervenons partout en France.";

describe("Grenoble, le siège", () => {
  it("seule : refusée ; avec « partout en France » : permise", () => {
    expect(grenobleSeule(SEULE)).toBe(true);
    expect(grenobleSeule(AVEC)).toBe(false);
    expect(grenobleSeule("Siège à Grenoble, missions dans toute la France")).toBe(false);
    expect(grenobleSeule("Partout en\u00a0France, depuis\nGrenoble")).toBe(false);
    expect(grenobleSeule("À Lyon.")).toBe(false);
  });

  it("textes de fiche : même règle, les autres interdits restent", () => {
    expect(estTextePropre(SEULE)).toBe(false);
    expect(estTextePropre(AVEC)).toBe(true);
    expect(estTextePropre(`${AVEC} 100 €`)).toBe(false);
    expect(estLieuPropre("Grenoble")).toBe(true);
  });

  it("modèle d'e-mail : même règle", () => {
    const v = (texte: string) =>
      validerModele("apporteur-dossier-lien", { objet: "Salut", texte }).ok;
    expect(v(SEULE)).toBe(false);
    expect(v(AVEC)).toBe(true);
  });

  it("méta d'une personne de Grenoble : la ville est dite, avec « partout en France »", () => {
    for (let i = 0; i < 40; i++) {
      const e = {
        slug: `g${i}`,
        nom: "Léa",
        fonction: "Conseillère en organisation",
        ville: "Grenoble",
        departement: "38",
      };
      for (const m of [metaSeoV3(e), metaBesoinVilleV3(e)]) {
        expect(m).toMatch(/à Grenoble et partout en France/i);
        expect(m.length).toBeLessThanOrEqual(158);
      }
      // Titre : pas la place pour les deux, donc pas de ville seule.
      expect(titreSeoV3(e)).not.toMatch(/grenoble/i);
    }
  });
});

describe("Grenoble, méta trop longue", () => {
  it("prénom long : la phrase reste entière, quitte à dire le département sans Grenoble", () => {
    for (let i = 0; i < 40; i++) {
      const m = metaBesoinVilleV3({
        slug: `l${i}`,
        nom: "Jean-Baptiste Maximilien",
        fonction: "Conseiller",
        ville: "Grenoble",
        departement: "38",
      });
      expect(m).not.toMatch(/toutes\.$/);
      expect(m).toMatch(/(organisations|fédérations|tailles|cette page|ici)\.( Écrivez[^.]*\.)?$/);
      expect(grenobleSeule(m)).toBe(false);
      expect(m.length).toBeLessThanOrEqual(158);
    }
  });
});
