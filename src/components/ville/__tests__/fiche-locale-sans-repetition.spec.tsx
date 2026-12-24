/**
 * Fiche locale des villes : la liste de l'écosystème ne répète pas la catégorie que le rôle dit
 * déjà (« Aéroport, aéroport de la métropole »), sans rien perdre du rôle.
 */
import { describe, expect, it } from "vitest";

import { FICHES_LOCALES } from "@/content/villes/fiches-locales";
import { descriptionInstitution } from "@/content/villes/fiches-locales/description-institution";

const REPETITION =
  /(?<!\p{L})(pôle(?: de compétitivité)?|technop[ôo]le|zone d.activités?|université|école|french tech|gare|aéroport), (?:(?:grande?|grand) )?\1/iu;

describe("fiche locale — catégorie et rôle", () => {
  const institutions = Object.values(FICHES_LOCALES).flatMap((f) => f.institutions);

  it("lit les fiches", () => {
    expect(institutions.length).toBeGreaterThan(100);
  });

  it("ne répète jamais la catégorie", () => {
    const fautives = institutions
      .map((i) => `${i.nom} : ${descriptionInstitution(i)}`)
      .filter((t) => REPETITION.test(t) || / : CCI, /u.test(t));
    expect(fautives).toEqual([]);
  });

  it("garde le rôle entier, et la catégorie quand elle apporte une information", () => {
    for (const i of institutions) {
      const texte = descriptionInstitution(i);
      expect(texte.endsWith(i.role.replace(/^pôle (?!de compétitivité)/u, ""))).toBe(true);
    }
    expect(
      descriptionInstitution({
        categorie: "aeroport",
        nom: "Aéroport de Rennes",
        role: "aéroport de la métropole",
      }),
    ).toBe("aéroport de la métropole");
    expect(
      descriptionInstitution({
        categorie: "pole",
        nom: "Cap Digital",
        role: "pôle européen de la transition numérique",
      }),
    ).toBe("pôle de compétitivité européen de la transition numérique");
    expect(
      descriptionInstitution({
        categorie: "ecole",
        nom: "BSB",
        role: "établissement supérieur",
      }),
    ).toBe("École, établissement supérieur");
  });
});
