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
    "Le risque est de reprendre un ancien prix sans le recaler sur la quantité et la matière.",
    "Comparez trois devis récents repris d'un ancien prix avec le coût réel de la série.",
    "Le prix barre laiton varie chaque semaine.",
  ])("vocabulaire de l'atelier, accepté : %s", (t) => expect(barre(t)).toBe(false));

  it.each([
    "Notre ancien tarif était plus élevé.",
    "L'ancien tarif d'Axion-IA.com était de 1 990 €.",
    "L'ancien prix de la Journée IA était de 1 990 €.",
    "L'ancien tarif de 1 990 € passe à 1 490 € HT.",
    "Ancien prix : 1 990 €, maintenant 1 490 € HT.",
    "Au lieu de 1 990 €, 1 490 € HT.",
    "Prix barré : 990 €.",
    "Prix barré ! 990 €",
    "Ancien prix. Désormais 990 €.",
    "Journée IA : 1 490 € HT. Prix barré jusqu'au 31 janvier.",
    "Prix barré de la formation, valable jusqu'à la fin du mois.",
    "Ancien prix : {{price:journee-ia|flat}}",
    "990 € (ancien prix)",
    "Notre prix barré montre l'économie réalisée.",
    "Tarif de lancement : 1 490 € HT au lieu de l'ancien prix.",
  ])("prix Axion-IA.com, toujours refusé : %s", (t) => expect(barre(t)).toBe(true));
});
