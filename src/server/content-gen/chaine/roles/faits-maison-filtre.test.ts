/**
 * C44 : faits maison écrits dans les constantes de l'offre. La liste du vérificateur est FERMÉE :
 * si une constante change, ce test échoue et la liste doit suivre.
 */
import { describe, expect, it } from "vitest";
import { DESCRIPTION_ENTITE_FR, ZONE_LANGUES_JOURNEE_IA } from "@/content/journee-ia-commun";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { CompteurCout, type AppelModele } from "./commun";
import { verifierFaits } from "./verificateur-faits";

async function relever(phrase: string, verdict = "a_retirer") {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations: [{ affirmation: phrase, section: 0, verdict }] }),
    coutUsd: 0.3,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: `<h2>Qui sommes-nous ?</h2><p>${phrase}</p>`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r.corrections;
}

describe("les constantes de référence n'ont pas changé", () => {
  it("siège, zone, locaux, mise en place, formation", () => {
    expect(IDENTITE_LEGALE.ville).toBe("Grenoble");
    expect(ZONE_LANGUES_JOURNEE_IA).toBe("partout en France ; en français ou en anglais");
    expect(OFFRE_JOURNEE_IA.deroule.lieu).toBe(
      "dans les locaux de l’entreprise, partout en France",
    );
    expect(DESCRIPTION_ENTITE_FR).toContain(`Elle intervient ${ZONE_LANGUES_JOURNEE_IA}.`);
    expect(DESCRIPTION_ENTITE_FR).toContain(
      "Elle audite, forme selon l’entreprise et son secteur, et met en place des solutions sur mesure",
    );
    expect(DESCRIPTION_ENTITE_FR).toContain("une formation des équipes");
  });
});

describe("faits maison : phrases entières écartées", () => {
  it.each([
    "Axion-IA.com a son siège à Grenoble.",
    "Le siège d’Axion-IA.com est à Grenoble.",
    "Axion-IA.com intervient partout en France.",
    "Axion-IA.com intervient partout en France, en français ou en anglais.",
    "Axion-IA.com intervient dans les locaux de l’entreprise, partout en France.",
    "Axion-IA.com intervient dans vos locaux.",
    "Axion-IA.com intervient partout en France, dans les locaux de l'entreprise.",
    "Axion-IA.com met en place des solutions sur mesure.",
    "Axion-IA.com forme les équipes.",
    "Axion-IA.com forme vos équipes sur leurs propres tâches.",
  ])("%s", async (p) => {
    expect(await relever(p)).toEqual([]);
    expect(await relever(p, "a_nuancer")).toEqual([]);
  });
});

describe("faits maison : tout ajout reste bloquant", () => {
  it.each([
    "Axion-IA.com a son siège à Lyon.",
    "Axion-IA.com a un bureau à Grenoble.",
    "Le siège est à Grenoble.",
    "Axion-IA.com a son siège à Grenoble depuis 2019.",
    "Axion-IA.com intervient partout en France et en Suisse.",
    "Axion-IA.com forme 200 équipes partout en France.",
    "Axion-IA.com forme vos équipes et double votre productivité.",
    "Axion-IA.com a formé les équipes de Dupont Frères.",
    "Axion-IA.com met en place des outils certifiés.",
    "Axion-IA.com met en place des solutions sur mesure en trois jours.",
    "Axion-IA.com intervient partout en France avec ses agences.",
  ])("%s", async (p) => {
    expect(await relever(p)).toHaveLength(1);
  });
});
