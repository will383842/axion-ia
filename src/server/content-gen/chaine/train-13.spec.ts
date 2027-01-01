/**
 * Train 13 : les contrôles lisent le texte affiché (ni balises, ni adresses, ni marques internes),
 * une reprise en tête qui désigne la phrase retirée est traitée, le lieu du titre est vérifié.
 * Textes inventés.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { PROBLEME_REPRISE_ORPHELINE, reparerDefautsDeFond } from "./reparation-fond";
import { trierCorrections, type Correction } from "./roles/commun";
import { lirePhrases } from "./roles/lecture-verification";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";
import { CODES_FORME } from "./fond-forme";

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
    orphelines: r.gardes.filter((g) => g.probleme === PROBLEME_REPRISE_ORPHELINE),
    corps: r.article.bodyHtml,
  };
};

const GARDEE = "Comparez vos lots.";
const PARTIE = "La pièce coûte 412 € en atelier.";
const SUITE = "Notez ensuite le résultat.";

describe("point 3 : reprise en tête de ce qui vient d'être retiré", () => {
  it.each([
    "Vérifiez ce point avec la durée retenue.",
    "Appliquez cette règle à chaque poste.",
    "Pour cette durée, prévenez l'équipe.",
    "Gardez cette obligation en tête.",
    "Avant ce délai, réunissez l'équipe.",
    "Reportez ce chiffre sur la fiche.",
    "Relisez ce texte avec le chef.",
  ])("elle part avec la phrase retirée : %s", (orpheline) => {
    const r = reparer(`<p>${GARDEE} ${PARTIE}</p><p>${orpheline} ${SUITE}</p>`);
    expect(r.retires).toEqual([PARTIE, orpheline]);
    expect(r.orphelines).toEqual([]);
  });

  it.each([
    ["un chiffre", `<p>${GARDEE} ${PARTIE}</p><p>Vérifiez ce point en 3 étapes. ${SUITE}</p>`],
    ["une source", `<p>${GARDEE} ${PARTIE}</p><p>Vérifiez ce point selon l'INSEE. ${SUITE}</p>`],
    ["une puce", `<ul><li>${GARDEE} ${PARTIE}</li><li>Vérifiez ce point. ${SUITE}</li></ul>`],
    ["seule dans son paragraphe", `<p>${GARDEE} ${PARTIE}</p><p>Vérifiez ce point.</p>`],
  ])("avec %s : gardée, à relire", (_n, html) => {
    const r = reparer(html);
    expect(r.retires).toEqual([PARTIE]);
    expect(r.orphelines).toHaveLength(1);
    expect(r.corps).not.toMatch(/<(p|li)[^>]*>\s*<\/\1>/);
  });

  it("la phrase d'avant est conservée : rien ne bouge", () => {
    const r = reparer(`<p>${PARTIE} ${GARDEE}</p><p>Vérifiez ce point. ${SUITE}</p>`);
    expect(r.retires).toEqual([PARTIE]);
    expect(r.orphelines).toEqual([]);
  });
});

const LIEU = "lieu_du_titre_absent";
const avecTitre = (h1: string, article: ArticleRedige = ARTICLE) =>
  analyserArticle({ ...ENTREE, structure: { ...ENTREE.structure, h1 } }, article).filter(
    (c) => c.probleme === LIEU,
  );

describe("point 4 : le lieu du titre est nommé dans le texte", () => {
  it.each([
    ["Usinage à Oyonnax : par où commencer ?", "Oyonnax"],
    ["Devis d'atelier au Mans : que faire ?", "Le Mans"],
  ])("absent : %s", (h1, ville) => {
    const [c, ...reste] = avecTitre(h1);
    expect(reste).toEqual([]);
    expect(c?.section).toBe("directAnswer");
    expect(c?.attendu).toContain(ville);
    expect(CODES_FORME.has(LIEU)).toBe(true);
  });

  it("une adresse ne nomme pas la ville", () => {
    const a = {
      ...ARTICLE,
      directAnswer: `${ARTICLE.directAnswer} <a href='/fr/oyonnax'>Voir</a>`,
    };
    expect(avecTitre("Usinage à Oyonnax", a)).toHaveLength(1);
  });

  it("nommé : rien", () => {
    const a = { ...ARTICLE, directAnswer: `À Oyonnax, ${ARTICLE.directAnswer}` };
    expect(avecTitre("Usinage à Oyonnax", a)).toEqual([]);
  });

  it.each([
    "Usinage : par où commencer ?",
    "Passer à la suite en atelier",
    "Oyonnax et ses ateliers",
  ])("lieu pas sûr : %s", (h1) => expect(avecTitre(h1)).toEqual([]));

  it("seul, il ne déclenche aucun appel ; avec un autre renvoi, il part avec lui", () => {
    const lieu: Correction = { section: "directAnswer", probleme: LIEU, attendu: "x" };
    const autre: Correction = { section: 0, probleme: "ouverture_absente", attendu: "y" };
    const o = { plafondAtteint: false, demandeur: "redacteur" };
    expect(trierCorrections([lieu], o)).toEqual({ aAppliquer: [], aRelire: [lieu] });
    expect(trierCorrections([autre, lieu], o).aAppliquer).toEqual([autre, lieu]);
  });
});
