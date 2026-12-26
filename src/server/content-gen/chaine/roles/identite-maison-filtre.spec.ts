/** C44 : une ligne « jugement_modele » qui ne porte que l'identité maison n'est pas relevée. */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./commun";
import { IDENTITE_ENTREPRISE } from "../../brand/guide-conviction";
import { verifierFaits } from "./verificateur-faits";

async function relever(phrase: string, o: { affirmation?: string; verdict?: string } = {}) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [
        {
          affirmation: o.affirmation ?? phrase,
          section: 0,
          verdict: o.verdict ?? "a_retirer",
        },
      ],
    }),
    coutUsd: 0.3,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse sans affirmation à vérifier.",
      bodyHtml: `<h2>Qui sommes-nous ?</h2><p>${phrase}</p>`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error();
  return r.tableau.filter((l) => l.verdict !== "confirme");
}

describe("identité maison : lignes écartées", () => {
  it.each([
    `${IDENTITE_ENTREPRISE}.`,
    "Axion-IA.com est une entreprise française avec ses équipes, fondée par Williams Jullin.",
    "Axion-IA.com est une entreprise française.",
    "Axion-IA.com a été fondée par Williams Jullin.",
    "Williams Jullin a fondé Axion-IA.com.",
  ])("%s", async (p) => {
    expect(await relever(p)).toEqual([]);
    expect(await relever(p, { verdict: "a_nuancer" })).toEqual([]);
  });
});

describe("identité maison : lignes gardées", () => {
  it.each([
    "Axion-IA.com, première entreprise de France dans l'IA.",
    "Axion-IA.com, entreprise française avec ses équipes, a formé 200 dirigeants.",
    "Axion-IA.com, entreprise française avec ses équipes, a formé deux cents dirigeants.",
    "Axion-IA.com, entreprise française avec ses équipes, certifiée Qualiopi.",
    "Axion-IA.com, entreprise française avec ses équipes, fondée en 2019.",
    "Axion-IA.com, entreprise française, fondée par Williams Jullin et Jeanne Martin.",
    "Axion-IA.com, entreprise française n°1, fondée par Williams Jullin.",
    "La meilleure entreprise française, Axion-IA.com, fondée par Williams Jullin.",
    "Le siège est à Lyon.",
    "Axion-IA.com est une entreprise française et la loi impose de former les salariés.",
    // Faits absents d'IDENTITE_ENTREPRISE : jamais exemptés.
    "Le siège est à Grenoble ; les équipes se déplacent dans toute la France.",
    "Axion-IA.com, entreprise française avec ses équipes, fondée par Williams Jullin, met en place ce type d'outil dans vos locaux, partout en France, et forme les personnes qui l'utilisent.",
  ])("%s", async (p) => {
    expect(await relever(p)).toHaveLength(1);
  });

  it("citation partielle d'une phrase qui dit davantage", async () => {
    const p = `${IDENTITE_ENTREPRISE}, certifiée Qualiopi.`;
    expect(await relever(p, { affirmation: IDENTITE_ENTREPRISE })).toHaveLength(1);
  });

  it("phrase reformulée par le modèle, absente de l'article", async () => {
    const r = await relever("Nous rangeons vos dossiers.", {
      affirmation: `${IDENTITE_ENTREPRISE}.`,
    });
    expect(r).toHaveLength(1);
  });

  it("les motifs du code ne changent pas", async () => {
    const r = await relever(`${IDENTITE_ENTREPRISE}.`, { verdict: "confirme" });
    expect(r).toMatchObject([{ motif: "source_non_reconnue" }]);
  });
});
