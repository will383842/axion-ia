/**
 * Essai 11 (C575) : un article retenu à tort à cause du commentaire d'un exemple chiffré juste.
 * Le paragraphe qui suit immédiatement le tableau d'un exemple étiqueté appartient à l'exemple si
 * chacun de ses nombres en vient. Textes inventés d'après l'essai, aucun appel payant.
 */
import { describe, expect, it } from "vitest";
import essai from "./__fixtures__/essai-10-c575.json";
import { evaluerB03 } from "../porte-qualite/criteres/doctrine";
import type { ContenuPorte } from "../porte-qualite/types";
import { reparerDefautsDeFond } from "./reparation-fond";
import { CompteurCout, type AppelModele } from "./roles/commun";
import {
  PROMPT_REDACTEUR_SYSTEME,
  analyserArticle,
  type ArticleRedige,
  type EntreeRedaction,
} from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeRedaction;
const ARTICLE = essai.article as ArticleRedige;

const HYPOTHESES =
  "<p>Hypothèses de calcul : programmation 2 heures ; réglage 2 heures ; premier article 1 heure. Taux horaire machine et opérateur : 80 € HT. Matière : 4 € par pièce. Prix de vente : 20 € HT par pièce. Temps de coupe : 6 minutes par pièce. Mise en route : 5 heures × 80 € = 400 € HT.</p>";
const ligne = (...c: string[]) => `<tr>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const TABLEAU = `<table><thead><tr><th>Quantité</th><th>Mise en route</th><th>Coupe</th><th>Matière</th><th>Coût total</th><th>Chiffre d'affaires</th><th>Marge</th></tr></thead><tbody>${ligne("10", "400 €", "80 €", "40 €", "520 €", "200 €", "-320 €")}${ligne("50", "400 €", "400 €", "200 €", "1 000 €", "1 000 €", "0 €")}${ligne("200", "400 €", "1 600 €", "800 €", "2 800 €", "4 000 €", "1 200 €")}</tbody></table>`;
const PHRASE_10 =
  "Avec un forfait de mise en route égal à ces 400 € HT, ajouté au devis, la série à 10 pièces dégage 80 € de marge.";
const PHRASE_50 = "Celle à 50 pièces en dégage 400 €.";
const COMMENTAIRE = `${PHRASE_10} ${PHRASE_50}`;

const exemple = (suite: string) => `<div>${HYPOTHESES}${TABLEAU}${suite}</div>`;

/** Place le bloc à la fin de la section de rang 2. */
function avec(bloc: string): ArticleRedige {
  let i = -1;
  const bodyHtml = ARTICLE.bodyHtml
    .split(/(?=<h2[\s>])/)
    .map((m) => (m.startsWith("<h2") && ++i === 2 ? `${m}${bloc}` : m))
    .join("");
  return { ...ARTICLE, bodyHtml };
}

const chiffres = (a: ArticleRedige) =>
  analyserArticle(ENTREE, a)
    .filter((c) => c.probleme.startsWith("chiffre_"))
    .map((c) => `${String(c.section)} ${c.probleme} ${c.attendu}`);

async function retireesParLeVerificateur(a: ArticleRedige) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({ affirmations: [] }),
    coutUsd: 0,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: a.directAnswer,
      bodyHtml: a.bodyHtml,
      faq: a.faq,
      faits: ENTREE.faits,
      intertitresDuPlan: essai.structure.planHn.map((p) => p.intitule),
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r.tableau.filter((l) => l.verdict === "a_retirer").map((l) => l.affirmation);
}

describe("essai 11 : le commentaire du tableau appartient à l'exemple", () => {
  const juste = avec(exemple(`<p>${COMMENTAIRE}</p>`));

  it("rédacteur : aucun chiffre hors dossier", () => {
    expect(chiffres(juste)).toEqual([]);
  });

  it("vérificateur : le commentaire n'est pas retiré", async () => {
    const retirees = await retireesParLeVerificateur(juste);
    expect(retirees.filter((p) => /forfait de mise en route|en dégage/.test(p))).toEqual([]);
  });

  it("somme, différence et produit de deux nombres de l'exemple", () => {
    const p = "La série à 50 pièces coûte 1 000 €, soit 480 € de plus que celle à 10 pièces.";
    expect(chiffres(avec(exemple(`<p>${p}</p>`)))).toEqual([]);
  });
});

describe("essai 11 : ce qui reste refusé", () => {
  const refus = (suite: string) => chiffres(avec(exemple(suite)));

  it.each([
    ["nombre absent de l'exemple", "La série à 50 pièces dégage 437 € de marge."],
    ["pourcentage absent", "La série à 10 pièces dégage 80 % de marge."],
    ["année", "La série à 50 pièces dégage 400 € de marge en 2019."],
    ["étude invoquée", "Selon une étude, la série à 50 pièces dégage 400 € de marge."],
    ["gain d'un client", "Un client a gagné 400 € sur la série à 50 pièces."],
    ["gain promis au lecteur", "Vous gagnerez 400 € sur la série à 50 pièces."],
    ["garantie", "La marge de 400 € est garantie sur la série à 50 pièces."],
    ["organisme", "L'INSEE retient 400 € sur la série à 50 pièces."],
    ["lien externe", "La série à 50 pièces dégage <a href='https://exemple.fr/p'>400 €</a>."],
    ["prix maison", "La Journée IA coûte 400 €."],
    ["unité non comptée par l'exemple", "La série à 50 ateliers dégage 400 €."],
  ])("%s", (_nom, phrase) => {
    expect(refus(`<p>${phrase}</p>`)).not.toEqual([]);
  });

  it("un second paragraphe après le tableau", () => {
    const d = refus(`<p>${COMMENTAIRE}</p><p>La série à 10 pièces dégage 80 € de marge.</p>`);
    expect(d).not.toEqual([]);
  });

  it("un paragraphe séparé du tableau par un texte", () => {
    expect(refus(`<h3>Lecture</h3><p>${COMMENTAIRE}</p>`)).not.toEqual([]);
  });

  it("un tableau sans exemple étiqueté", () => {
    expect(chiffres(avec(`<div>${TABLEAU}<p>${COMMENTAIRE}</p></div>`))).not.toEqual([]);
  });
});

describe("essai 11 : la réparation ne laisse pas de phrase orpheline", () => {
  const reparer = (paragraphe: string) => {
    const a = avec(`<p>${paragraphe}</p>`);
    return reparerDefautsDeFond(ENTREE, a, analyserArticle(ENTREE, a));
  };

  it.each([
    "Celle à la suite demande le même relevé.",
    "Celui du lot suivant se lit de la même façon.",
    "Ces lignes se relèvent ensuite.",
    "L'autre se lit de la même façon.",
    "La seconde se lit de la même façon.",
  ])("retire aussi « %s »", (suite) => {
    const rep = reparer(`Comparez vos lots. Ailleurs, la pièce coûte 412 €. ${suite}`);
    if (!rep.ok) throw new Error(rep.raison);
    expect(rep.retraits.map((r) => r.texte)).toEqual(["Ailleurs, la pièce coûte 412 €.", suite]);
  });

  it.each(["Il faut relever les temps.", "Il existe un relevé simple.", "Il suffit de noter."])(
    "garde « %s », qui n'est pas une reprise",
    (suite) => {
      const rep = reparer(`Comparez vos lots. Ailleurs, la pièce coûte 412 €. ${suite}`);
      if (!rep.ok) throw new Error(rep.raison);
      expect(rep.retraits.map((r) => r.texte)).toEqual(["Ailleurs, la pièce coûte 412 €."]);
    },
  );
});

describe("essai 11 : B03 ne lit pas les montants de l'exemple comme des prix maison", () => {
  const b03 = (corpsHtml: string) =>
    evaluerB03({
      contentType: "blog_article",
      titre: "Rentabilité des petites séries",
      metaDescription: null,
      corpsHtml,
      directAnswer: null,
      keyTakeaway: null,
      champsSupplementaires: {},
      auteur: null,
      datePublished: null,
      dateModified: null,
    } as ContenuPorte);

  it("l'exemple étiqueté passe", () => {
    expect(b03(exemple(`<p>${COMMENTAIRE}</p>`))).toMatchObject({ statut: "ok" });
  });

  it("l'exemple enveloppé dans un marqueur d'apport passe aussi", () => {
    const corps = `<!--apport:A-->${exemple(`<p>${COMMENTAIRE}</p>`)}<!--/apport-->`;
    expect(b03(corps)).toMatchObject({ statut: "ok" });
  });

  it("un tarif connu dans l'exemple reste signalé", () => {
    const p = "<p>Forfait ajouté au devis : 1 990 € HT.</p>";
    const corps = exemple("").replace("Matière : 4 € par pièce.", "Forfait : 1 990 € HT.");
    expect(b03(corps).preuves).toEqual(["1 990 €"]);
    expect(b03(exemple(p)).statut).toBe("echec");
  });

  it("l'exemple placé dans l'article entier passe aussi", () => {
    const a = avec(exemple(`<p>${COMMENTAIRE}</p>`));
    expect(b03(a.bodyHtml).preuves ?? []).toEqual(b03(ARTICLE.bodyHtml).preuves ?? []);
  });

  it.each([
    ["faux tarif maison dans l'exemple", `<p>Notre formation coûte 70 € HT.</p>`],
    ["faux tarif maison hors exemple", `</div><p>Un texte.</p><p>La prestation coûte 70 € HT.</p>`],
    ["second paragraphe", `<p>${COMMENTAIRE}</p><p>Le forfait est à 80 € HT.</p>`],
  ])("%s : bloquant", (_nom, suite) => {
    expect(b03(exemple(suite)).statut).toBe("echec");
  });

  it("un faux tarif Axion-IA.com dans le paragraphe d'hypothèses reste bloquant", () => {
    const p = "<p>Hypothèses de calcul : la Journée IA coûte 70 € HT.</p>";
    expect(b03(p).statut).toBe("echec");
  });
});

describe("essai 11 : consignes du rédacteur", () => {
  it("constat de métier écrit comme une vérification chez le lecteur", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toMatch(/constat de métier/i);
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("jamais comme une fréquence ou une généralité");
  });

  it("FAQ : ni intertitre repris, ni question redite", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("aucune question ne reprend un intertitre");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("ni ne redit une autre question");
  });
});
