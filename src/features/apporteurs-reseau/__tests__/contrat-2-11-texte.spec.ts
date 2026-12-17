import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import {
  CONTRAT_V2_11_MARKDOWN,
  CONTRAT_VERSION_2_11,
  construireContrat2_11,
  contrat2_11Actif,
  gabaritContrat2_11,
} from "../contrat-v2-11";
import { CONTRAT_V2_9_MARKDOWN, gabaritDuContrat } from "../contrat-v2-9";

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

  it("empreinte FIGÉE : le texte 2.11 ne bouge pas sans décision", () => {
    expect(sha(CONTRAT_V2_11_MARKDOWN)).toBe(
      "4ad4dd5431843a6e837319e45807686000772c4962330a284c7d268ae1abf095",
    );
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
    expect(t).toContain("**réservé à compter de la prise d'effet** est régi par l'article 3.2");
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
    expect(t).toContain("(e) la propre société de l'Apporteur ou son employeur");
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
    expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(true);
    expect(gabaritContrat2_11({})).toBeNull();
    expect(gabaritContrat2_11({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(CONTRAT_V2_11_MARKDOWN);
  });
});
