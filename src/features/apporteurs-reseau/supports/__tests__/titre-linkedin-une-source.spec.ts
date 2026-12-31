// Deux titres LinkedIn différents pour le même champ : « Mes outils » et « Mon kit réseaux » en disent un seul
// quand les outils sont allumés ; éteints, le kit garde le sien. Données inventées.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { titreLinkedinGuide } from "../outils-guide";
import { descriptifDe } from "../reseaux/textes/descriptif";
import type { PersonneKit } from "../reseaux/types";

const personne = {
  accord: "f",
  lieu: "à Nantes",
  intitule: "Consultante",
  secteurs: [],
  url: "https://exemple.invalid/p",
  sansPage: false,
} as unknown as PersonneKit;

describe("titre LinkedIn", () => {
  it("éteint : le titre du kit d'aujourd'hui", () => {
    expect(descriptifDe(personne).titre).toContain("Formation et intégration de l");
    expect(descriptifDe(personne, { titreDuGuide: false })).toEqual(descriptifDe(personne));
  });

  it("allumé : le même texte que « Mes outils », le reste du descriptif inchangé", () => {
    const allume = descriptifDe(personne, { titreDuGuide: true });
    expect(allume.titre).toBe(titreLinkedinGuide("f"));
    expect({ ...allume, titre: "" }).toEqual({ ...descriptifDe(personne), titre: "" });
  });

  it("sans page : la mention neutre du kit, la même phrase", () => {
    const t = descriptifDe({ ...personne, sansPage: true }, { titreDuGuide: true }).titre;
    expect(t).toBe(
      "Avec Axion-IA.com | Transformer les entreprises : marges, chiffre d'affaires, productivité",
    );
  });
});
