/**
 * Essai 13 : un bon article refusé à tort pour trois causes. Textes inventés d'après l'essai, aucun
 * appel payant. Chaque tolérance a ses contre-exemples, qui doivent rester signalés.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { metaDescriptionDepuis } from "./orchestrateur";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const ARTICLE = essai.article as ArticleRedige;
const RANG = essai.structure.planHn.findIndex((p) => /lot de 10 ou de 50/.test(p.intitule));
const ANCIEN = essai.structure.planHn[RANG]!.intitule;
const LISTE = "Pourquoi le prix unitaire chute-t-il entre 1, 10 et 100 pièces ?";

/** L'article et son plan, avec `titre` au rang de l'exemple (`duPlan` : intitulé du plan). */
function cas(titre: string, duPlan: string = titre) {
  const planHn = essai.structure.planHn.map((p, i) =>
    i === RANG ? { ...p, intitule: duPlan } : p,
  );
  const entree = {
    brief: essai.brief,
    structure: { ...essai.structure, planHn },
    faits: essai.faits,
    maintenant: new Date(essai.maintenant),
  } as unknown as EntreeRedaction;
  const article = { ...ARTICLE, bodyHtml: ARTICLE.bodyHtml.replace(ANCIEN, titre) };
  return { entree, article, plan: planHn.map((p) => p.intitule) };
}

const redacteur = (titre: string, duPlan?: string) => {
  const c = cas(titre, duPlan);
  return analyserArticle(c.entree, c.article).filter((x) => x.probleme.startsWith("chiffre_"));
};

async function verificateur(titre: string, duPlan?: string): Promise<string> {
  const c = cas(titre, duPlan);
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations: essai.affirmations }),
    coutUsd: 0,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: c.article.directAnswer,
      bodyHtml: c.article.bodyHtml,
      faq: c.article.faq,
      faits: c.entree.faits,
      intertitresDuPlan: c.plan,
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return JSON.stringify([r.corrections, r.avertissements ?? []]);
}

describe("intertitre du plan : liste de tailles de lot", () => {
  it.each([
    LISTE,
    "Que change une série de 1, 10 ou 100 unités ?",
    "Comment chiffrer de 50 à 500 pièces ?",
  ])("admis : %s", async (titre) => {
    expect(redacteur(titre)).toEqual([]);
    expect(await verificateur(titre)).not.toContain(titre);
  });

  it.each([
    "Pourquoi le taux chute-t-il entre 1, 10 et 100 % ?",
    "Pourquoi le prix chute-t-il entre 1, 10 et 100 € ?",
    "Pourquoi le prix chute-t-il entre 1 €, 10 € et 100 pièces ?",
    "Comment gagner sur 1, 10 et 100 pièces ?",
    "Que disent 1, 10 et 100 clients ?",
    "Que faire entre 1, 10 et 100 heures ?",
    "Pourquoi 8 pièces sur 10, 50 et 100 pièces ?",
    "Qu'est-ce qui change depuis 2019, 10 et 100 pièces ?",
    "Qu'est-ce qui change entre 1,100 et 500 € ?",
    "Pourquoi une pièce coûte-t-elle 45 à 100 pièces ?",
    "Pourquoi le prix passe-t-il de 45 à 12 à 100 pièces ?",
    "Comment passer de 10 à 100 pièces par heure ?",
  ])("refusé : %s", async (titre) => {
    expect(redacteur(titre)).not.toEqual([]);
    expect(await verificateur(titre)).toContain(titre);
  });

  it("refusé : le même nombre dans un intertitre que le plan ne contient pas", async () => {
    expect(redacteur(LISTE, "Pourquoi le prix unitaire baisse-t-il ?")).not.toEqual([]);
    expect(await verificateur(LISTE, "Pourquoi le prix unitaire baisse-t-il ?")).toContain(LISTE);
  });
});

/** Lignes non confirmées restantes quand le modèle demande de retirer `phrase`. */
async function releve(phrase: string) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [{ affirmation: phrase, section: 0, verdict: "a_retirer" }],
    }),
    coutUsd: 0,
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
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r.tableau.filter((l) => l.verdict !== "confirme");
}

const SUITE =
  "audit de toute l'entreprise le matin, formation des équipes sur leurs tâches l'après-midi, rapport chiffré en heures et en euros";
const phrase = (verbe: string, langues = ", en français ou en anglais", ajout = "") =>
  `La Journée IA ${verbe} dans vos locaux, partout en France${langues} : ${SUITE}${ajout}.`;

describe("phrase de la maison reformulée", () => {
  it.each(["se déroule", "se tient", "a lieu"])("admise : %s, avec ou sans langues", async (v) => {
    expect(await releve(phrase(v))).toEqual([]);
    expect(await releve(phrase(v, ""))).toEqual([]);
  });

  it.each([
    ", et 3 ateliers l'ont suivie",
    ", et vos marges montent",
    ", comme chez Airbus",
    ", avec une certification Qualiopi",
    ", et en Suisse",
    ", et à Lyon",
    ", pendant deux jours",
    " : résultats garantis",
  ])("signalée : ajout « %s »", async (ajout) => {
    for (const langues of [", en français ou en anglais", ""])
      expect(await releve(phrase("se déroule", langues, ajout))).toHaveLength(1);
  });
});

const S1 = "Les petites séries en usinage peuvent être rentables.";
const S2 =
  "Le résultat dépend des temps hors coupe relevés : réglage, programmation, contrôle, ébavurage et chute matière.";
const REPONSE = `${S1} ${S2} Vendues au prix négocié pour une grande série, elles mangent la marge. Avec un prix par quantité, ces temps sont payés. Le but : protéger votre marge et l'argent qui reste en fin de mois.`;

describe("meta-description trop courte", () => {
  it("prend la première suite de phrases entières entre 110 et 160", () => {
    expect(metaDescriptionDepuis(REPONSE)).toBe(S2);
  });

  const court = "Oui, c'est possible.";
  const reprise = `Elles restent rentables quand ${"le temps est compté ".repeat(4)}par pièce.`;
  const autre = `Un prix par quantité paie ${"le temps de réglage ".repeat(4)}relevé.`;
  const longue = `${"un mot utile ".repeat(14)}final.`;

  it("écarte une suite qui commence par un mot de reprise si une autre convient", () => {
    expect(metaDescriptionDepuis(`${court} ${longue} ${reprise} ${longue} ${autre}`)).toBe(autre);
  });

  it("écarte aussi une suite qui commence par un mot de liaison", () => {
    const liaison = `Pourtant, on oublie encore ${"le temps de réglage ".repeat(4)}relevé.`;
    expect(metaDescriptionDepuis(`${court} ${longue} ${liaison} ${longue} ${autre}`)).toBe(autre);
  });

  it("garde la suite à mot de reprise s'il n'y en a pas d'autre", () => {
    expect(metaDescriptionDepuis(`${court} ${longue} ${reprise}`)).toBe(reprise);
  });

  it("aucune suite ne convient : comportement inchangé", () => {
    expect(metaDescriptionDepuis(`${court} ${longue}`)).toBe(court);
  });

  it("ne coupe pas sur une abréviation", () => {
    const fin = `M. Durand relève ${"le temps de réglage ".repeat(5)}chaque semaine.`;
    expect(metaDescriptionDepuis(`${court} ${longue} ${fin}`)).toBe(fin);
  });

  it("déjà entre 110 et 160 : inchangée", () => {
    expect(metaDescriptionDepuis(`${S2} ${S1} ${S2}`)).toBe(S2);
  });
});
