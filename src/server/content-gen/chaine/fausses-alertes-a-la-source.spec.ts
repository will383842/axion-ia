/** Fausses alertes supprimées à la source, et ce qui reste un doute non publiable. */
import { describe, expect, it } from "vitest";

import { verifierReglesMarque, CompteurCout, type AppelModele } from "./roles/commun";
import { verifierFaits } from "./roles/verificateur-faits";
import { naturesSensibles, type NatureSensible } from "./roles/natures-sensibles";

async function verifier(corps: string, affirmations: unknown[] = []) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations }),
    coutUsd: 0.1,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: `<h2>Ranger ses dossiers</h2>${corps}`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}
const notees = (r: Awaited<ReturnType<typeof verifier>>) =>
  (r.avertissements ?? []).map((a) => a.verification?.affirmation);

describe("phrase non examinée : un doute pour chacune des huit natures, jamais bloquante", () => {
  const cas: ReadonlyArray<readonly [NatureSensible, string]> = [
    ["chiffre", "La méthode évite 45 % des oublis."],
    ["date", "Cette règle vaut depuis septembre."],
    ["loi", "La loi encadre ce classement."],
    ["organisme", "La CNIL suit ce classement."],
    ["financement", "Un OPCO peut financer cette démarche."],
    ["resultat", "Ce classement améliore la rentabilité."],
    ["promesse", "Ce classement est garanti sans oubli."],
    ["sante", "Ce classement protège la santé des équipes."],
  ];
  it.each(cas)("%s", async (nature, phrase) => {
    expect(naturesSensibles(phrase)).toContain(nature);
    const r = await verifier(`<p>${phrase}</p>`);
    expect(r.corrections).toEqual([]);
    expect(r.verdict).toBe("verifie");
    expect(notees(r)).toContain(phrase);
    expect(r.avertissements?.[0]?.verification?.motif).toBe("non_examinee");
  });

  it("une phrase ordinaire n'est pas signalée", async () => {
    const r = await verifier("<p>Rangez vos dossiers chaque vendredi.</p>");
    expect(r.avertissements).toBeUndefined();
  });
});

describe("bloc d'exemple", () => {
  const exemple = (li: string) => `<p>Hypothèses de calcul :</p><ul><li>${li}</li></ul>`;

  it("chiffres et résultats de calcul DANS le bloc : rien ; hors du bloc : doute", async () => {
    const dedans = await verifier(exemple("10 dossiers par jour, soit 50 par semaine."));
    expect(dedans.avertissements).toBeUndefined();
    const dehors = await verifier("<p>Une équipe traite 50 dossiers par semaine.</p>");
    expect(notees(dehors)).toHaveLength(1);
  });

  it("un prix de la maison n'est jamais exempté", async () => {
    const r = await verifier(exemple("La formation Axion-IA.com coûte 10 € par personne."));
    expect(notees(r)).toHaveLength(1);
  });
});

describe("règles de marque : fausses alertes", () => {
  it.each([
    "Le prix barré est encadré par la loi.",
    "<s>ancienne formule</s> La nouvelle formule.",
    "La loi définit l'ancien prix.",
  ])("ancien prix ou prix barré sans montant : %s", (t) => {
    expect(verifierReglesMarque(t)).not.toContain("prix_barre");
  });

  it.each(["<s>990 €</s> 790 €", "Prix barré : 990 €.", "Ancien prix : 990 €."])(
    "avec un montant : %s",
    (t) => expect(verifierReglesMarque(t)).toContain("prix_barre"),
  );

  it("« avocat » dans le nom d'une source du dossier, sans lien", () => {
    const nom = "Village des Avocats";
    expect(verifierReglesMarque(`<p>Source : ${nom}.</p>`, [], [nom])).not.toContain("avocat");
    expect(verifierReglesMarque(`<p>Article relu par ${nom}.</p>`, [], [nom])).toContain("avocat");
    expect(verifierReglesMarque("<p>Voyez un avocat.</p>", [], [nom])).toContain("avocat");
  });
});

describe("ce qui reste grave", () => {
  it("source qui ne dit pas le chiffre : « confirme » rétrogradé, bloquant", async () => {
    const phrase = "La méthode évite 45 % des oublis.";
    const r = await verifier(`<p>${phrase}</p>`, [
      {
        affirmation: phrase,
        section: 0,
        verdict: "confirme",
        sourceUrl: "https://x.fr",
        extrait: "Rien.",
      },
    ]);
    expect(r.verdict).toBe("a_corriger");
    expect(r.corrections).toHaveLength(1);
  });
});
