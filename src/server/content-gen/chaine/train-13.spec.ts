/**
 * Train 13 : les contrôles lisent le texte affiché (ni balises, ni adresses), en temps borné ; le
 * rédacteur reçoit le titre commandé. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { reparerDefautsDeFond } from "./reparation-fond";
import { CompteurCout } from "./roles/commun";
import { lirePhrases } from "./roles/lecture-verification";
import {
  analyserArticle,
  redigerArticle,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;

const URL_ISO = "https://www.iso.org/standard/9001";
const AVEC_ISO: EntreeRedaction = {
  ...ENTREE,
  faits: [
    ...ENTREE.faits,
    {
      ...ENTREE.faits[0]!,
      enonce: "La norme compte 4 120 certificats.",
      valeur: "4 120",
      extrait: "La norme 9001 compte 4 120 certificats.",
      editeur: "Organisme Exemple",
      url: URL_ISO,
    },
  ],
};

const chiffresDeFaq = (question: string, answer: string) =>
  analyserArticle(AVEC_ISO, { ...ARTICLE, faq: [{ question, answer }] })
    .filter((c) => c.section === "faq" && c.probleme.startsWith("chiffre_"))
    .map((c) => c.probleme);

const FICHE = `<a href='${URL_ISO}'>la fiche officielle</a>`;

describe("point 2 : un nombre dans une adresse n'est pas un chiffre du texte", () => {
  it.each([
    ["réponse", "Où lire la règle ?", `Lisez ${FICHE} avant de commencer.`],
    ["question", `Que dit ${FICHE} ?`, "Elle décrit la démarche."],
  ])("%s", (_n, question, answer) => {
    expect(chiffresDeFaq(question, answer)).toEqual([]);
  });

  it("réponse directe", () => {
    const pb = analyserArticle(AVEC_ISO, {
      ...ARTICLE,
      directAnswer: `${ARTICLE.directAnswer} Lisez ${FICHE}.`,
    });
    expect(
      pb.filter((c) => c.section === "directAnswer" && c.probleme.startsWith("chiffre_")),
    ).toEqual([]);
  });

  it.each([
    ["sans lien", "La pièce coûte 412 € en atelier."],
    ["avec un lien", `La pièce coûte 412 € selon ${FICHE}.`],
    ["chiffre du dossier sans source", "La norme compte 4 120 certificats."],
    ["chiffre du dossier, autre lien", "<a href='https://a.example/x'>Voici</a> 4 120 sites."],
  ])("un vrai chiffre sans source reste refusé : %s", (_n, answer) => {
    expect(chiffresDeFaq("Que retenir ?", answer)).not.toEqual([]);
  });

  it.each([
    ["lien de la source", `${FICHE} recense 4 120 certificats.`],
    ["éditeur nommé", "Organisme Exemple recense 4 120 certificats."],
  ])("chiffre sourcé admis : %s", (_n, answer) => {
    expect(chiffresDeFaq("Que retenir ?", answer)).toEqual([]);
  });

  it("vérification : l'adresse ne fait pas une phrase à examiner", () => {
    const lu = lirePhrases({
      directAnswer: `Lisez ${FICHE}.`,
      bodyHtml: "",
      faq: [{ question: "Où lire la règle ?", answer: `Lisez ${FICHE}.` }],
      faits: ENTREE.faits,
    });
    expect([...lu.verifiables, ...lu.admises]).toEqual([]);
  });
});

describe("point 2 : temps borné", () => {
  it.each(["<", "<a ", "<a>", "<!--"])("50 000 « %s » en moins de 2 secondes", (motif) => {
    const texte = `${motif.repeat(50_000)} La pièce coûte 412 €.`;
    const a = {
      ...ARTICLE,
      directAnswer: texte,
      faq: [{ question: "Que retenir ?", answer: texte }],
    };
    const debut = performance.now();
    const defauts = analyserArticle(ENTREE, a);
    // La réparation relit l'article à chaque candidat : mesurée sur les seuls « < » demandés.
    if (motif === "<") reparerDefautsDeFond(ENTREE, a, defauts);
    expect(performance.now() - debut).toBeLessThan(2000);
  });
});

describe("point 3 : le rédacteur voit le titre commandé", () => {
  const demande = async (e: EntreeRedaction): Promise<string> => {
    let user = "";
    await redigerArticle(
      e,
      async (r) => {
        user ||= r.user;
        throw new Error("arrêt");
      },
      new CompteurCout(),
    ).catch(() => undefined);
    return user;
  };
  const LIGNE =
    "Titre commandé : Usinage à Oyonnax (s'il porte un lieu, nomme ce lieu dans l'introduction).";

  it("une ligne quand l'entrée le porte, rien sinon", async () => {
    const avec = await demande({ ...ENTREE, titreCommande: "Usinage à Oyonnax" });
    const sans = await demande(ENTREE);
    expect(avec.split("\n\n")).toContain(LIGNE);
    expect(avec.replace(`\n\n${LIGNE}`, "")).toBe(sans);
  });
});
