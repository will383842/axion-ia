/**
 * Relecture du train 11 : la réparation choisit les repères de droit d'après le sujet ET le texte ;
 * une phrase exacte sur l'AI Act n'est plus retirée quand le sujet n'en parle pas.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { reparerDefautsDeFond } from "./reparation-fond";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;
const URL_1744 = "https://eur-lex.europa.eu/eli/reg/2026/1744/oj";

const EXACTE = `Depuis le 27 juillet 2026, l'article 4 de l'<a href="${URL_1744}">AI Act</a> demande de favoriser la maîtrise de l'IA.`;
const FAUTIVE = "Ailleurs, la pièce coûte 412 €.";

describe("réparation : les repères suivent le texte", () => {
  it("la phrase exacte sur l'AI Act reste, la phrase au chiffre inventé part", () => {
    let i = -1;
    const bodyHtml = ARTICLE.bodyHtml
      .split(/(?=<h2[\s>])/)
      .map((m) =>
        m.startsWith("<h2") && ++i === 2 ? `${m}<p>Comparez vos lots. ${EXACTE} ${FAUTIVE}</p>` : m,
      )
      .join("");
    const article = { ...ARTICLE, bodyHtml };
    const r = reparerDefautsDeFond(ENTREE, article, analyserArticle(ENTREE, article));
    if (!r.ok) throw new Error(r.raison);
    expect(r.retraits.map((x) => x.texte)).toEqual([FAUTIVE]);
    expect(r.article.bodyHtml).toContain(EXACTE);
  });
});
