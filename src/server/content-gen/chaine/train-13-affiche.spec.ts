/**
 * Train 13 : un chiffre ÉCRIT dans la FAQ ou la réponse directe est refusé comme par `main`, même
 * entre « < » et « > » ou dans un commentaire. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";

const URL_ISO = "https://www.iso.org/standard/9001";
const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  maintenant: new Date(essai.maintenant),
  faits: [
    ...essai.faits,
    {
      ...essai.faits[0]!,
      enonce: "La norme compte 4 120 certificats.",
      valeur: "4 120",
      extrait: "La norme 9001 compte 4 120 certificats.",
      editeur: "Organisme Exemple",
      url: URL_ISO,
    },
  ],
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;

const refus = (a: ArticleRedige, section: "faq" | "directAnswer") =>
  analyserArticle(ENTREE, a)
    .filter((c) => c.section === section && c.probleme.startsWith("chiffre_"))
    .map((c) => c.probleme);

const ECRITS = [
  "Un coût <412 € par pièce> reste à prévoir.",
  "Un coût < 412 € par pièce > reste à prévoir.",
  "Un coût <412 € par pièce reste à prévoir.",
  "Un coût de 412 € > au devis.",
  "Comptez <<412 €>> par pièce.",
  "Comptez </ 412 €> par pièce.",
  "Comptez <b <412 €> par pièce.",
  "Comptez <!-- 412 € --> par pièce.",
  "Comptez <!--apport:B-->412 €<!--/apport--> par pièce.",
  "Comptez <strong>412 €</strong> par pièce.",
  "La pièce coûte 412 € en atelier.",
  "La norme compte 4 120 certificats.",
  `<a href='${URL_ISO}'></a> La norme compte 4 120 certificats.`,
  `<a href='${URL_ISO}'> </a> La norme compte 4 120 certificats.`,
  `<a href='${URL_ISO}'>&nbsp;</a> La norme compte 4 120 certificats.`,
  `<a href='${URL_ISO}'><img src='x.png'></a> La norme compte 4 120 certificats.`,
  `<a href='${URL_ISO}'><!-- fiche --></a> La norme compte 4 120 certificats.`,
  `<!-- <a href='${URL_ISO}'>fiche</a> --> La norme compte 4 120 certificats.`,
  "<a href='https://a.example/x'>Voici</a> 4 120 sites.",
];

describe("point 2 : un chiffre écrit reste refusé", () => {
  it.each(ECRITS)("réponse de FAQ : %s", (answer) => {
    expect(refus({ ...ARTICLE, faq: [{ question: "Que retenir ?", answer }] }, "faq")).not.toEqual(
      [],
    );
  });

  it.each(ECRITS)("question de FAQ : %s", (question) => {
    const faq = [{ question, answer: "Elle décrit la démarche." }];
    expect(refus({ ...ARTICLE, faq }, "faq")).not.toEqual([]);
  });

  it.each(ECRITS)("réponse directe : %s", (texte) => {
    const a = { ...ARTICLE, directAnswer: `${ARTICLE.directAnswer} ${texte}` };
    expect(refus(a, "directAnswer")).not.toEqual([]);
  });
});
