import { describe, expect, it } from "vitest";

import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { HUB_GENERAL_FR, HUB_PAR_MODULE_FR } from "../hub-contenu";
import { titreAffiche } from "@/server/image-bank/utils/titre-affiche";
import { decouperInsecables, marqueEntiere } from "@/lib/galerie/typographie";

/** Charte § 0 : « Axion-IA.com » partout, sauf la raison sociale « Axion IA SAS ». */
const NOM_INCOMPLET = /Axion[ -]IA(?!\.com|\s+SAS\b)/;

describe("marqueEntiere", () => {
  it("écrit « Axion-IA.com », avec un trait d'union ou une espace au départ", () => {
    expect(marqueEntiere("Logo Axion IA : tous droits réservés.")).toBe(
      "Logo Axion-IA.com : tous droits réservés.",
    );
    expect(marqueEntiere("Le logo d'Axion-IA, en couleurs")).toBe(
      "Le logo d'Axion-IA.com, en couleurs",
    );
  });
  it("ne touche ni la marque déjà entière, ni la raison sociale, ni un logo décrit « sans .com »", () => {
    for (const t of [
      "Logo Axion-IA.com horizontal",
      "© 2026 Axion IA SAS",
      "Logo Axion-IA seul, sans .com, dans une pilule orange",
    ])
      expect(marqueEntiere(t)).toBe(t);
  });
});

describe("logos : le nom affiché est « Axion-IA.com »", () => {
  it("mention de droits, partout où elle est reprise", () => {
    expect(MENTION_LOGO_DROITS_RESERVES).toBe(
      "Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.",
    );
  });
  it("textes de la galerie par rubrique : aucun nom incomplet", () => {
    expect(JSON.stringify(HUB_PAR_MODULE_FR.logo)).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(JSON.stringify([HUB_GENERAL_FR, HUB_PAR_MODULE_FR])).not.toMatch(NOM_INCOMPLET);
  });
  it("titre des fiches et des vignettes, dans la limite de 60 signes", () => {
    const logo = { module: "logo" };
    expect(titreAffiche("Logo Axion-IA horizontal sur fond blanc", logo)).toBe(
      "Logo Axion-IA.com horizontal sur fond blanc",
    );
    // Suffixe de gabarit retiré d'abord : la marque qui reste est complétée.
    expect(titreAffiche("Logo Axion IA | Axion-IA", logo)).toBe("Logo Axion-IA.com");
    // Trop long une fois complété : laissé entier plutôt que coupé.
    const long = "Logo Axion-IA en pilule, posé au centre d'un grand carré gris";
    expect(titreAffiche(long.slice(0, 58), logo)).toBe(long.slice(0, 58).trim());
  });
});

describe("mots jamais coupés en fin de ligne", () => {
  it.each([",", ".", ")"])("la ponctuation « %s » reste collée à la marque", (signe) => {
    expect(decouperInsecables(`Présenter Axion-IA.com${signe} partout`)).toContainEqual({
      texte: `Axion-IA.com${signe}`,
      insecable: true,
    });
  });
  it.each(["rendez-vous", "Rendez-vous", "start-up", "Axion-IA.com"])("« %s »", (mot) => {
    expect(decouperInsecables(`Titre : ${mot} ici`)).toContainEqual({
      texte: mot,
      insecable: true,
    });
  });
});
