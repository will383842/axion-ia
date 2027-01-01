/**
 * Train 13 : après un retrait, les phrases retirées sont EXACTEMENT celles de `main`. La désignation
 * en tête (« Vérifiez ce point ») n'est jamais retirée, seulement signalée à relire. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { PROBLEME_REPRISE_ORPHELINE, reparerDefautsDeFond } from "./reparation-fond";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;

const GARDEE = "Comparez vos lots.";
const PARTIE = "La pièce coûte 412 € en atelier.";
const SUITE = "Notez ensuite le résultat.";

const reparer = (html: string) => {
  let i = -1;
  const bodyHtml = ARTICLE.bodyHtml
    .split(/(?=<h2[\s>])/)
    .map((m) => (m.startsWith("<h2") && ++i === 2 ? `${m}${html}` : m))
    .join("");
  const a = { ...ARTICLE, bodyHtml };
  const r = reparerDefautsDeFond(ENTREE, a, analyserArticle(ENTREE, a));
  if (!r.ok) throw new Error(r.raison);
  return {
    retires: r.retraits.map((x) => x.texte),
    orphelines: r.gardes
      .filter((g) => g.probleme === PROBLEME_REPRISE_ORPHELINE)
      .map((g) => g.phrase),
  };
};

/** [phrase qui suit, signalée à relire] */
const CAS: ReadonlyArray<readonly [string, boolean]> = [
  ["Vérifiez ce point avec la durée retenue.", true],
  ["Appliquez cette règle à chaque poste.", true],
  ["Pour cette durée, prévenez l'équipe.", true],
  ["Gardez cette obligation en tête.", true],
  ["Avant ce délai, réunissez l'équipe.", true],
  ["Reportez ce chiffre sur la fiche.", true],
  ["Relisez ce texte avec le chef.", true],
  ["Affichez cet article à l'atelier.", true],
  ["Notez ce montant sur la fiche.", true],
  ["Surveillez ce seuil chaque lundi.", true],
  ["Suivez ces étapes : relever, comparer, noter.", false],
  ["Retenez ce point : comparez avant de conclure.", false],
  ["Appliquez cette règle : un relevé par lot.", false],
  ["Vérifiez ces points avec le chef.", false],
  ["Gardez ces obligations en tête.", false],
  ["Préparez cette liste avec le chef.", false],
  ["Relevez cette étape sur la fiche.", false],
  ["Comparez ensuite vos relevés.", false],
  ["Réunissez l'équipe avant de conclure.", false],
  ["Chaque poste garde sa fiche.", false],
  ["Cette règle vaut pour chaque poste.", true],
  ["Ce point reste à vérifier.", true],
  ["Cela se vérifie au poste.", false],
];

describe("point 1 : les retraits sont ceux de main", () => {
  it.each(CAS)("paragraphe suivant : %s", (phrase, signalee) => {
    const r = reparer(`<p>${GARDEE} ${PARTIE}</p><p>${phrase} ${SUITE}</p>`);
    expect(r.retires).toEqual([PARTIE]);
    expect(r.orphelines).toEqual(signalee ? [phrase] : []);
  });

  it.each(CAS)("même paragraphe : %s", (phrase, signalee) => {
    const r = reparer(`<p>${GARDEE} ${PARTIE} ${phrase} ${SUITE}</p>`);
    // Reprises que `main` retirait déjà avec la phrase.
    const reprise = /^(?:Cette |Ce |Cela )/.test(phrase);
    expect(r.retires).toEqual(reprise ? [PARTIE, phrase] : [PARTIE]);
    expect(r.orphelines).toEqual(signalee && !reprise ? [phrase] : []);
  });

  it("la règle est encore écrite juste avant : rien n'est retiré ni signalé", () => {
    const suite = "Appliquez cette règle à chaque poste.";
    const r = reparer(`<p>${PARTIE} La règle est simple.</p><p>${suite} ${SUITE}</p>`);
    expect(r.retires).toEqual([PARTIE]);
    expect(r.orphelines).toEqual([]);
  });
});
