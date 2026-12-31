/**
 * Train 11, lot 4 : après un retrait, une phrase qui renvoie en son milieu à ce qui est parti
 * (« ces trois éléments », « cette lecture ») part aussi ; jamais si l'antécédent est encore là.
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

const reparer = (paragraphe: string) => {
  let i = -1;
  const bodyHtml = ARTICLE.bodyHtml
    .split(/(?=<h2[\s>])/)
    .map((m) => (m.startsWith("<h2") && ++i === 2 ? `${m}<p>${paragraphe}</p>` : m))
    .join("");
  const a = { ...ARTICLE, bodyHtml };
  const r = reparerDefautsDeFond(ENTREE, a, analyserArticle(ENTREE, a));
  if (!r.ok) throw new Error(r.raison);
  return r;
};
const retirer = (paragraphe: string) => reparer(paragraphe).retraits.map((x) => x.texte);

const DEBUT = "Comparez vos lots.";
const PARTIE = "Ailleurs, la pièce à 412 € demande la date, le temps et le poste.";
const ORPHELINE = "Une fiche unique qui porte ces trois éléments répond à cette lecture.";

describe("lot 4 : la phrase devenue orpheline part avec son antécédent", () => {
  it.each([
    ORPHELINE,
    "Une fiche unique porte ces 3 éléments.",
    "Le chef d'atelier reprend ensuite cette lecture.",
    "L'équipe vérifie ensuite ce dernier point.",
  ])("%s", (suite) => {
    expect(retirer(`${DEBUT} ${PARTIE} ${suite}`)).toEqual([PARTIE, suite]);
  });
});

describe("lot 4 : l'antécédent encore présent protège la phrase", () => {
  it.each([
    ["énumération gardée", "Notez la date, le temps et le poste.", ORPHELINE],
    ["nom gardé", "Cette lecture du relevé aide.", "Le chef reprend ensuite cette lecture."],
    [
      "cité dans la phrase même",
      DEBUT,
      "Notez la date, le temps et le poste : ces trois éléments.",
    ],
  ])("%s", (_nom, debut, suite) => {
    const partie = "Ailleurs, la pièce coûte 412 €.";
    expect(retirer(`${debut} ${partie} ${suite}`)).toEqual([partie]);
  });

  it("rien n'est parti juste avant : rien ne bouge", () => {
    expect(retirer(`${DEBUT} Ailleurs, la pièce coûte 412 €. Notez tout. ${ORPHELINE}`)).toEqual([
      "Ailleurs, la pièce coûte 412 €.",
    ]);
  });
});

describe("lot 4 : le paragraphe n'est jamais vidé", () => {
  it("la phrase orpheline reste seule et est signalée à la relecture", () => {
    const r = reparer(`${PARTIE} ${ORPHELINE}`);
    expect(r.retraits.map((x) => x.texte)).toEqual([PARTIE]);
    expect(r.gardes.map((g) => g.phrase)).toContain(ORPHELINE);
  });
});

describe("relecture : la phrase retirée ne portait pas l'antécédent", () => {
  const partie = "Ailleurs, la pièce coûte 412 €.";
  it.each([
    ["Lisez le plan avec votre régleur.", "Faites cette lecture avant chaque devis."],
    ["Contrôlez la matière puis le délai.", "Insistez sur ce dernier point."],
  ])("%s … %s", (debut, suite) => {
    expect(retirer(`${debut} ${partie} ${suite}`)).toEqual([partie]);
  });

  it("le nom est dans la phrase retirée : la suite part", () => {
    const portee = "Ailleurs, cette lecture coûte 412 €.";
    const suite = "Le chef reprend ensuite cette lecture.";
    expect(retirer(`${DEBUT} ${portee} ${suite}`)).toEqual([portee, suite]);
  });
});
