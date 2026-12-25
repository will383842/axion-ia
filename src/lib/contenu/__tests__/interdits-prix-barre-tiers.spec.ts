import { describe, expect, it } from "vitest";
import { detecterInterdits } from "../interdits-publication";

const OPTS = { actualite: false, financementPublicAutorise: false };
const barre = (t: string) => detecterInterdits(t, OPTS).some((d) => d.code === "prix-barre");

describe("prix-barre : seuls les prix d'Axion-IA.com sont visés", () => {
  it.each([
    "Le fournisseur a relevé l'ancien tarif du fournisseur de 20 %.",
    "L'ancien tarif de ChatGPT Team incluait moins d'usages.",
    "Selon l'éditeur, l'ancien prix des licences a été supprimé.",
  ])("tiers cité, accepté : %s", (t) => expect(barre(t)).toBe(false));

  it.each([
    "Notre ancien tarif était plus élevé.",
    "L'ancien tarif d'Axion-IA.com était de 1 990 €.",
    "L'ancien prix de la Journée IA était de 1 990 €.",
    "L'ancien tarif de 1 990 € passe à 1 490 € HT.",
    "Ancien prix : 1 990 €, maintenant 1 490 € HT.",
    "Au lieu de 1 990 €, 1 490 € HT.",
  ])("prix Axion-IA.com, toujours refusé : %s", (t) => expect(barre(t)).toBe(true));
});
