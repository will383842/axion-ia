/**
 * Essai 10 (C575) : un bon article retenu à tort puis abîmé. Rejeu de l'article exact et des verdicts
 * de la trace, sans aucun appel payant (une phrase de l'article, variante d'un ancien slogan, est
 * réécrite dans la copie). Chaque contre-exemple part de cet article juste et exige que
 * SEUL l'ajout faux soit refusé.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { reparerDefautsDuVerificateur, reparerDefautsDeFond } from "./reparation-fond";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;

const IDENTITE =
  "Axion-IA.com, entreprise française avec ses équipes, fondée par Williams Jullin, intervient dans les locaux des ateliers, partout en France, depuis son siège de Grenoble.";
const JOURNEE =
  "La Journée IA se tient dans vos locaux, partout en France ; en français ou en anglais ; audit de toute l'entreprise le matin, formation des équipes sur leurs tâches l'après-midi, rapport chiffré en heures et en euros.";
const MARGE = "Le taux de marge rapporte la marge au coût de revient.";
const ORGAVISION = "Le site orgavision.fr rappelle cette distinction";

const chiffres = (a: ArticleRedige) =>
  analyserArticle(ENTREE, a)
    .filter((c) => c.probleme.startsWith("chiffre_"))
    .map((c) => `${String(c.section)} ${c.probleme} ${c.attendu}`);

/** Ajoute un paragraphe à la fin de la section de rang `rang`. */
function ajouter(rang: number, paragraphe: string, a: ArticleRedige = ARTICLE): ArticleRedige {
  let i = -1;
  const morceaux = a.bodyHtml.split(/(?=<h2[\s>])/);
  const bodyHtml = morceaux
    .map((m) => (m.startsWith("<h2") && ++i === rang ? `${m}<p>${paragraphe}</p>` : m))
    .join("");
  return { ...a, bodyHtml };
}

/** Conclusion et ouverture de la section de l'exemple reprennent ses résultats. */
const CONCLUSION = ajouter(
  5,
  "Comparez les deux lots. Sur le lot de 10, la pièce revient à 65,00 € au lieu de 32 €.",
);

async function verifier(
  article: ArticleRedige,
  affirmations: ReadonlyArray<object> = essai.affirmations,
) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations }),
    coutUsd: 0,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: article.directAnswer,
      bodyHtml: article.bodyHtml,
      faq: article.faq,
      faits: ENTREE.faits,
      intertitresDuPlan: essai.structure.planHn.map((p) => p.intitule),
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

const retirees = async (a: ArticleRedige, lignes?: ReadonlyArray<object>) =>
  (await verifier(a, lignes)).corrections.map((c) => c.verification?.affirmation);

describe("essai 10 rejoué", () => {
  it("aucun chiffre hors dossier : intertitre du plan et résultats de l'exemple", () => {
    expect(chiffres(ARTICLE)).toEqual([]);
    expect(chiffres(CONCLUSION)).toEqual([]);
  });

  it("vérificateur : seule la phrase sur orgavision.fr est retirée, les trois autres restent", async () => {
    const r = await verifier(ARTICLE);
    expect(r.corrections.map((c) => c.verification?.affirmation)).toEqual([
      expect.stringContaining(ORGAVISION),
    ]);
    const rep = reparerDefautsDuVerificateur(ENTREE, ARTICLE, r.corrections);
    if (!rep.ok) throw new Error(rep.raison);
    const texte = JSON.stringify(rep.article);
    for (const p of [IDENTITE, JOURNEE, MARGE]) expect(texte).toContain(p);
    expect(texte).not.toContain(ORGAVISION);
  });

  it("l'intertitre chiffré du plan n'est plus signalé par le vérificateur", async () => {
    const r = await verifier(ARTICLE);
    const signalees = (r.avertissements ?? []).map((c) => c.verification?.affirmation);
    expect(signalees).not.toContain("Combien coûte vraiment une pièce en lot de 10 ou de 50 ?");
  });

  it("réparation : une conclusion reprenant l'exemple n'est pas retirée avec le faux chiffre", () => {
    const a = ajouter(5, "Gardez ce calcul. Ailleurs, la pièce coûte 412 €.", CONCLUSION);
    const rep = reparerDefautsDeFond(ENTREE, a, analyserArticle(ENTREE, a));
    if (!rep.ok) throw new Error(rep.raison);
    expect(rep.retraits.map((x) => x.texte)).toEqual(["Ailleurs, la pièce coûte 412 €."]);
    expect(rep.gardes).toEqual([]);
  });
});

describe("contre-exemples : toujours refusés, et eux seuls", () => {
  it.each([
    ["chiffre de l'exemple repris dans une AUTRE section", 3, "La pièce revient à 65,00 €."],
    ["faux chiffre d'étude", 5, "Selon une étude, 65,00 € sont perdus sur chaque pièce."],
    ["chiffre d'un organisme", 5, "L'INSEE retient 65,00 € par pièce."],
    ["prix maison repris après l'exemple", 5, "La Journée IA coûte 60 €."],
    ["chiffre absent de l'exemple", 5, "La pièce revient à 71,00 €."],
  ])("%s", (_nom, rang, phrase) => {
    const defauts = chiffres(ajouter(rang, phrase, CONCLUSION));
    expect(defauts).toHaveLength(1);
    expect(defauts[0]).toMatch(new RegExp(`^${rang} chiffre_hors_dossier`));
  });

  it("résultat promis avec un chiffre de l'exemple, confirmé sans source : retiré", async () => {
    const phrase = "Vous gagnerez 65,00 € par pièce.";
    const lignes = [
      ...essai.affirmations,
      { affirmation: phrase, section: 5, verdict: "confirme", sourceUrl: null },
    ];
    const r = await retirees(ajouter(5, phrase), lignes);
    expect(r).toEqual([expect.stringContaining(ORGAVISION), phrase]);
  });

  it("prix maison faux DANS un exemple", () => {
    const a = ajouter(5, "Hypothèses de calcul : la Journée IA coûte 990 €.", CONCLUSION);
    expect(chiffres(a)).toEqual([expect.stringContaining("990")]);
  });

  it.each([
    ["client inventé", "L'atelier Durand confirme cette méthode."],
    ["client inventé sans nom", "Un de nos clients applique cette méthode."],
    ["certification inventée", "Cette méthode est certifiée par un organisme indépendant."],
  ])("%s : confirmé sans source, retiré", async (_nom, phrase) => {
    const lignes = [
      ...essai.affirmations,
      { affirmation: phrase, section: 2, verdict: "confirme", sourceUrl: null },
    ];
    const r = await retirees(ajouter(2, phrase), lignes);
    expect(r).toEqual([expect.stringContaining(ORGAVISION), phrase]);
  });

  it.each([
    IDENTITE.replace("Grenoble", "Lyon"),
    IDENTITE.replace("intervient", "a formé 200 ateliers, intervient"),
    IDENTITE.replace("Williams Jullin", "Jeanne Martin"),
    IDENTITE.replace("intervient", "certifiée Qualiopi, intervient"),
    JOURNEE.replace("rapport chiffré", "gain garanti, rapport chiffré"),
    JOURNEE.replace("La Journée IA", "La Journée IA à 990 €"),
  ])("présentation avec un morceau inconnu : %s", async (phrase) => {
    const a = ajouter(6, phrase);
    const r = await retirees(a, [
      ...essai.affirmations,
      { affirmation: phrase, section: 6, verdict: "a_retirer" },
    ]);
    expect(r).toEqual([expect.stringContaining(ORGAVISION), phrase]);
  });
});
