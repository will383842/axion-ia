import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import {
  ARTICLE_12_1_BIS_2_11,
  CONTRAT_V2_11_MARKDOWN,
  CONTRAT_VERSION_2_11,
  construireContrat2_11,
  contrat2_11Actif,
  gabaritContrat2_11,
  noticePorteTroisAns,
} from "../contrat-v2-11";
import { CONTRAT_V2_9_MARKDOWN, gabaritDuContrat } from "../contrat-v2-9";
import { RESUME_CE_QUI_CHANGE } from "../avenant/resume-changements";
import { TEXTE_AVENANT_2_11 } from "../avenant/texte-avenant-2-11";

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

/** Les phrases qui doivent rester MOT POUR MOT celles de la 2.9 (articles 2.2 et 3.2, « aucune obligation… »). */
const INCHANGEES = [
  "**2.2** **Aucun objectif, aucun quota, aucun volume minimum ne lui est assigné.**",
  "**L'Apporteur n'est tenu à aucun résultat : ni l'absence de rendez-vous d'une entreprise qu'il a déclarée, ni la fin d'une réservation provisoire (article 3.2), ni le nombre ou la fréquence de ses déclarations ne constituent un manquement, et aucun ne peut fonder l'une de ces mesures.**",
  "L'Apporteur n'a l'obligation ni d'obtenir un rendez-vous, ni d'en obtenir un nombre déterminé, ni d'accomplir aucune démarche après sa déclaration. La validation ne fait naître par elle-même aucune commission : la commission ne naît que dans les conditions de l'article 4.",
];

describe("contrat 2.11 : texte construit depuis la 2.9", () => {
  it("la 2.8 et la 2.9 restent figées (le gabarit en service ne change pas)", () => {
    expect(CONTRAT_V2_11_MARKDOWN).not.toBe(CONTRAT_V2_9_MARKDOWN);
    expect(gabaritDuContrat("2.11")).toBe(CONTRAT_V2_MARKDOWN);
    expect(gabaritDuContrat("2.9")).toBe(CONTRAT_V2_9_MARKDOWN);
    expect(CONTRAT_VERSION_2_11).toBe("2.11");
  });

  it("empreinte FIGÉE : le texte 2.9 ne bouge pas (la 2.11 est construite dessus, des contrats 2.9 sont signés)", () => {
    expect(sha(CONTRAT_V2_9_MARKDOWN)).toBe(
      "379d3331b5d247ea5f97c129312d3af06c07d848032cab854eca5f291b1f93f7",
    );
  });

  it("empreinte FIGÉE : le texte 2.11 ne bouge pas sans décision", () => {
    expect(sha(CONTRAT_V2_11_MARKDOWN)).toBe(
      "1b4a6055df99c2a90e6e00115e425aace2e7cf3669345905aa16f29e05a22aa1",
    );
  });

  it("4.5 ter : aucune commission sur la commande de l'Apporteur ou de sa propre entreprise (2.11 seulement)", () => {
    const clause =
      "**4.5 ter — Commande de l'Apporteur ou de sa propre entreprise.** Aucune commission n'est due sur une commande passée par l'Apporteur ou par sa propre entreprise, c'est-à-dire une entreprise portant le même numéro SIREN que lui, y compris lorsque la demande a été faite depuis sa page ou son lien personnel. Ce cas n'est pas un manquement et n'a aucune autre conséquence pour l'Apporteur ; une commission versée à ce titre fait l'objet d'une reprise par avoir d'autofacture, selon les modalités de l'article 4.5, dans les vingt-quatre mois de son versement, par exception à la dernière phrase de l'article 5.7.";
    expect(CONTRAT_V2_11_MARKDOWN).toContain(clause);
    expect(CONTRAT_V2_11_MARKDOWN.split("**4.5 ter").length - 1).toBe(1);
    expect(CONTRAT_V2_11_MARKDOWN.indexOf("**4.5 ter")).toBeLessThan(
      CONTRAT_V2_11_MARKDOWN.indexOf("**4.6 — Parrainage.**"),
    );
    expect(CONTRAT_V2_9_MARKDOWN).not.toContain("4.5 ter");
    expect(CONTRAT_V2_9_MARKDOWN).not.toContain(
      "une entreprise portant le même numéro SIREN que lui",
    );
    expect(CONTRAT_V2_MARKDOWN).not.toContain("4.5 ter");
  });

  it("5.7 existe dans la 2.11 et corrige une commission excessive par un avoir", () => {
    expect(CONTRAT_V2_11_MARKDOWN).toContain("**5.7 — Ajustements.**");
    expect(CONTRAT_V2_11_MARKDOWN).toContain("par un\navoir d'autofacture (commission excessive)");
  });

  it("12.1 bis : dans le texte 2.11 avant 12.2, réserve en tête de 12.1, résiliation de l'article 11.1 seulement", () => {
    const t = CONTRAT_V2_11_MARKDOWN;
    expect(t.split("**12.1 bis**").length - 1).toBe(1);
    expect(t).toContain(ARTICLE_12_1_BIS_2_11);
    expect(t).toContain(
      "**12.1** Sous réserve de l'article 12.1 bis, les réservations provisoires",
    );
    expect(t.indexOf("**12.1 bis**")).toBeGreaterThan(t.indexOf("**12.1** Sous réserve"));
    expect(t.indexOf("**12.1 bis**")).toBeLessThan(t.indexOf("**12.2**"));
    expect(ARTICLE_12_1_BIS_2_11).toContain("au titre de l'article 11.1, les réservations");
    expect(ARTICLE_12_1_BIS_2_11).not.toMatch(/article 16/);
    expect(CONTRAT_V2_9_MARKDOWN).not.toContain("12.1 bis");
    expect(CONTRAT_V2_MARKDOWN).not.toContain("12.1 bis");
  });

  it("11.1 bis et 12.1 : la réservation, non la tenue (vocabulaire de la 2.9 retiré)", () => {
    const t = CONTRAT_V2_11_MARKDOWN;
    expect(t).toContain("les rendez-vous réservés pendant le préavis valident l'attribution");
    expect(t).toContain("un rendez-vous réservé après cette date est sans effet");
    expect(t).not.toContain("qui ont lieu pendant le préavis");
    expect(t).not.toContain("même s'il a été pris avant elle");
    expect(CONTRAT_V2_9_MARKDOWN).toContain("qui ont lieu pendant le préavis");
  });

  it("article 21 : la survie couvre 3.4, 3.4 bis et 3.7 ; la 2.9 reste figée", () => {
    expect(CONTRAT_V2_11_MARKDOWN).toContain(
      "Les articles 3.1, 3.2, 3.3, 3.4, 3.4 bis, 3.5, 3.6, 3.7, 4, 5",
    );
    expect(CONTRAT_V2_9_MARKDOWN).toContain("Les articles 3.3, 3.5, 4, 5");
  });

  it("l'article 3.7 est dans le résumé ET dans l'avenant, avec « (moins favorable) » ; case 1 complète", () => {
    const r = (RESUME_CE_QUI_CHANGE["2.11"] ?? []).join("\n");
    expect(r).toContain(
      "ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord",
    );
    expect(r).toContain(
      "même depuis votre page. Une commission déjà versée à ce titre est reprise",
    );
    expect(r).toContain(
      "aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (moins favorable).",
    );
    expect(TEXTE_AVENANT_2_11).toContain(
      "ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord",
    );
    expect(TEXTE_AVENANT_2_11).toContain("(article 4.5 ter ; moins favorable)");
    expect(TEXTE_AVENANT_2_11).toContain("(articles 3.7 et 4.5 bis ; moins favorable)");
    expect(TEXTE_AVENANT_2_11).toContain(
      "« J'ai lu le résumé des changements, y compris ce qui m'est moins favorable »",
    );
  });

  it("l'avenant cite 12.1 bis tel quel, sans l'article 16, et garde l'engagement unilatéral", () => {
    expect(TEXTE_AVENANT_2_11).toContain(`> ${ARTICLE_12_1_BIS_2_11}`);
    expect(TEXTE_AVENANT_2_11.split("12.1 bis** Lorsque").length - 1).toBe(1);
    expect(TEXTE_AVENANT_2_11).not.toContain("ou de l'article 16");
    expect(TEXTE_AVENANT_2_11).toContain("engagement unilatéral");
    expect(TEXTE_AVENANT_2_11).not.toContain("ajouter en tête");
  });

  it("le résumé de l'avenant porte la conservation de trois ans et les réservations maintenues", () => {
    const r = (RESUME_CE_QUI_CHANGE["2.11"] ?? []).join("\n");
    expect(r).toContain("conservées trois ans");
    expect(r).toContain("vos réservations et attributions en cours continuent jusqu'à leur terme");
  });

  it("7.2 : durée de conservation chiffrée (trois ans), plus de « sans échéance » ; la 2.9 reste figée", () => {
    expect(CONTRAT_V2_9_MARKDOWN).toContain("sans échéance fixée à l'avance");
    expect(CONTRAT_V2_11_MARKDOWN).not.toContain("sans échéance");
    expect(CONTRAT_V2_11_MARKDOWN).toContain(
      "pendant trois ans à compter de leur réception ou du dernier contact venu de la personne",
    );
    expect(CONTRAT_V2_11_MARKDOWN).toContain("sont mises à l'écart");
  });

  it("les articles 2.2 et « aucune obligation… » sont inchangés mot pour mot", () => {
    for (const phrase of INCHANGEES) {
      expect(CONTRAT_V2_9_MARKDOWN, phrase.slice(0, 40)).toContain(phrase);
      expect(CONTRAT_V2_11_MARKDOWN, phrase.slice(0, 40)).toContain(phrase);
    }
  });

  it("13.5 adapté, validation même si le rendez-vous n'a pas lieu", () => {
    const t = CONTRAT_V2_11_MARKDOWN;
    expect(t).not.toContain("règle du premier rendez-vous tenu");
    expect(t).toContain(
      "**réservé à compter de la prise d'effet** est régi, avec l'attribution qui en naît, par les articles 3.2, 3.4, 3.7 et 4.5 bis",
    );
    expect(t).toContain(
      "les commandes et les commissions déjà nées restent régies, grille comprise",
    );
    expect(t).toContain(
      "et même s'il est ensuite reporté, annulé ou n'a pas lieu. La réservation d'un rendez-vous s'entend de sa prise, au sens de l'alinéa suivant.",
    );
    expect(t).toContain("Lorsqu'aucun rendez-vous");
    expect(t).toContain(
      "versions antérieures à la 2.8 : confirmation habituelle ; versions 2.8 et 2.9 : rendez-vous pris et tenu",
    );
    expect(t).not.toContain("version 2.6 : confirmation habituelle");
  });

  it("3.2 : validation par la réservation, et les règles de la tenue sont supprimées", () => {
    const t = CONTRAT_V2_11_MARKDOWN;
    expect(t).toContain("validation par la réservation d'un rendez-vous.**");
    expect(t).toContain("**Validation par la réservation d'un rendez-vous.**");
    expect(t).not.toContain("ne valide pas l'attribution tant qu'il n'a pas eu lieu");
    expect(t).not.toContain("est réputé avoir eu lieu");
    expect(t).not.toContain("la réservation est maintenue jusqu'au jour où il a lieu");
    expect(t).not.toContain("dans les quinze jours.\n");
    expect(t).toContain(
      "Ne vaut pas réservation celle que l'Apporteur, ou une personne agissant pour son compte, effectue lui-même.",
    );
    expect(t).toContain("un lien de réservation personnel et des modèles de message");
    expect(t).toContain("leur usage est libre (article 2.3) et sans conséquence (article 2.7)");
    expect(t).toContain("le nombre de jours restants de la réservation provisoire");
    expect(t).toContain("ni instruction ni relance");
    expect(t).toContain("10 par jour et par Apporteur");
    expect(t).toContain(
      "dans les cinq jours ouvrés** suivant le jour de la réservation du rendez-vous",
    );
  });

  it("3.3 bis, 3.4, 3.5 et 3.7", () => {
    const t = CONTRAT_V2_11_MARKDOWN;
    expect(t).toContain(
      "(e) la propre entreprise de l'Apporteur, au sens de l'article 4.5 ter, ou son employeur",
    );
    expect(t).toContain("**6 mois à compter du jour de la réservation du rendez-vous**");
    expect(t).toContain("(« pris et tenu »)");
    expect(t).toContain(
      "une réservation faite ou provoquée par l'Apporteur sans l'accord de l'entreprise",
    );
  });

  it("vocabulaire : aucun « ! », jamais « garanti », aucun prix ajouté", () => {
    const ajoute = CONTRAT_V2_11_MARKDOWN.split("\n").filter(
      (l) => !CONTRAT_V2_9_MARKDOWN.split("\n").includes(l),
    );
    const texte = ajoute.join("\n");
    expect(texte).not.toContain("!");
    expect(texte.toLowerCase()).not.toContain("garanti");
    expect(texte).not.toMatch(/€|euros?/i);
  });

  it("une ancre absente ou ambiguë fait ÉCHOUER la construction", () => {
    expect(() => construireContrat2_11("texte sans ancre")).toThrow(/ancre introuvable/);
    expect(() => construireContrat2_11(CONTRAT_V2_9_MARKDOWN + CONTRAT_V2_9_MARKDOWN)).toThrow(
      /ancre introuvable ou ambiguë/,
    );
  });

  it("l'interrupteur n'est allumé que par la valeur exacte « true »", () => {
    expect(contrat2_11Actif({})).toBe(false);
    for (const v of ["", "1", "TRUE", "True", "yes", " true", "true "])
      expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: v }), v).toBe(false);
    // « true » ne suffit plus : la notice publique doit aussi annoncer la durée (garde dans le code).
    const duree = noticePorteTroisAns();
    expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(duree);
    expect(gabaritContrat2_11({})).toBeNull();
    expect(gabaritContrat2_11({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(
      duree ? CONTRAT_V2_11_MARKDOWN : null,
    );
  });
});
