/**
 * Train 11, lot 1 : le vérificateur voit l'éditeur et la date de chaque source, et une affirmation
 * recopiée avec ses balises retrouve sa phrase. Textes inventés, aucun appel payant.
 */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./roles/commun";
import type { FaitSource } from "./roles/collecteur-faits";
import { verifierFaits } from "./roles/verificateur-faits";
import { verifierPhrasesCiblees } from "./roles/verification-ciblee";

const URL_SOURCE = "https://www.exemple.fr/barometre";
const EXTRAIT = "Le délai maximal de paiement entre entreprises est de 60 jours.";
const fait = (o: Partial<FaitSource> = {}): FaitSource => ({
  enonce: "Le délai maximal est de 60 jours.",
  valeur: "60 jours",
  extrait: EXTRAIT,
  url: URL_SOURCE,
  editeur: "Observatoire Exemple",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
  ...o,
});

function espion(sortie: unknown) {
  const vu: string[] = [];
  const appel: AppelModele = async (o) => {
    vu.push(JSON.stringify(o));
    return { texte: JSON.stringify(sortie), coutUsd: 0, sources: [] };
  };
  return { appel, vu };
}

const PHRASE = `Le <a href="${URL_SOURCE}">délai maximal de paiement</a> est de 60 jours.`;
const article = {
  directAnswer: "Une réponse courte.",
  bodyHtml: `<h2>Payer à temps</h2><p>${PHRASE}</p>`,
  faq: [],
};
const entree = (faits: FaitSource[]) => ({
  ...article,
  faits,
  testerLien: async (url: string) => ({ statut: 200, urlFinale: url }),
});

const PUBLIE = "Observatoire Exemple, publié le 2026-03-10";

describe("lot 1 : la source est montrée au vérificateur", () => {
  it("vérificateur complet : éditeur et date au dossier", async () => {
    const { appel, vu } = espion({ affirmations: [] });
    await verifierFaits(entree([fait()]), appel, new CompteurCout());
    expect(vu[0]).toContain(PUBLIE);
  });

  it("vérification ciblée : éditeur et date au dossier", async () => {
    const { appel, vu } = espion({ phrases: [] });
    const cibles = [{ phrase: "Le délai est de 60 jours.", section: 0 }];
    await verifierPhrasesCiblees(
      { ...article, faits: [fait()] },
      cibles,
      appel,
      new CompteurCout(),
    );
    expect(vu[0]).toContain(PUBLIE);
  });

  it("donnée absente : rien d'inventé", async () => {
    const { appel, vu } = espion({ affirmations: [] });
    await verifierFaits(
      entree([fait({ editeur: null, datePublication: "" })]),
      appel,
      new CompteurCout(),
    );
    expect(vu[0]).not.toContain("publié le");
    expect(vu[0]).not.toContain("null");
  });

  it("affirmation recopiée avec son lien : la phrase est retrouvée et la remarque transmise", async () => {
    const { appel } = espion({
      affirmations: [
        { affirmation: PHRASE, section: 0, verdict: "a_nuancer", remarque: "Préciser le cas." },
      ],
    });
    const r = await verifierFaits(entree([fait()]), appel, new CompteurCout());
    if (r.verdict === "illisible") throw new Error(r.raison);
    expect(r.tableau.filter((l) => l.motif === "non_examinee")).toEqual([]);
    expect(r.tableau.map((l) => l.affirmation).join(" ")).not.toContain("<a");
    const avis = r.avertissements ?? [];
    expect(avis.filter((c) => c.probleme.startsWith("phrase_non_examinee"))).toEqual([]);
    expect(avis.map((c) => c.verification?.nuance?.remarque)).toContain("Préciser le cas.");
  });
});
