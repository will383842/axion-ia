/**
 * La Journée IA regarde toute l'entreprise : une fiche n'annonce jamais « 3 à 5 » tâches,
 * priorités, processus ou cas d'usage. Ne porte que sur les fiches de ce dossier : ni les
 * articles, ni la génération, ni la publication.
 */
import { describe, expect, it } from "vitest";
import { KB_AUDITS } from "./audits";
import { KB_INTERVENTIONS_FORMATIONS } from "./interventions-formations";
import { KB_UN_A_UN } from "./un-a-un";
import { KB_IMPLEMENTATIONS } from "./implementations";
import { KB_SITES_WEB_AUGMENTES } from "./sites-web-augmentes";
import { KB_VILLES_ALL } from "./villes-facts";

/** Jusqu'à deux mots entre le nombre et le nom : « 3 à 5 grandes priorités ». */
const NOMBRE_ANNONCE =
  /(?<![\p{L}\p{N}])(?:3|trois)\s+à\s+(?:5|cinq)\s+(?:[\p{L}-]+\s+){0,2}?(?:tâches?|priorités?|process(?:us)?|cas\s+d['’]\s?usages?)(?![\p{L}])/iu;

const TOUS = [
  ...KB_AUDITS,
  ...KB_INTERVENTIONS_FORMATIONS,
  ...KB_UN_A_UN,
  ...KB_IMPLEMENTATIONS,
  ...KB_SITES_WEB_AUGMENTES,
  ...KB_VILLES_ALL,
];

describe("fiches : aucun nombre de tâches ou de priorités", () => {
  it("aucune fiche n'en annonce", () => {
    expect(TOUS.filter((f) => NOMBRE_ANNONCE.test(f.text)).map((f) => f.id)).toEqual([]);
  });

  it.each([
    "Vos 3 à 5 priorités sont écrites.",
    "Nous retenons trois à cinq tâches.",
    "Les 3 à 5 plus grosses tâches.",
    "Trois à cinq processus à revoir.",
    "De 3 à 5 process.",
    "Vos 3 à 5 cas d’usage.",
    "Vos 3\u00a0à\u00a05 cas d'usage.",
  ])("refuse « %s »", (texte) => {
    expect(NOMBRE_ANNONCE.test(texte)).toBe(true);
  });

  it.each(["De 3 à 5 jours.", "Une équipe de 13 à 5 personnes.", "Trois à cinq semaines."])(
    "laisse passer « %s »",
    (texte) => {
      expect(NOMBRE_ANNONCE.test(texte)).toBe(false);
    },
  );
});
