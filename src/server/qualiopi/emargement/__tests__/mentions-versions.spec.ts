/**
 * Versions des mentions de la feuille de présence : le texte courant dit « permet de vérifier »,
 * les textes « v2 » et « cs-v1 » déjà présentés restent rendables au caractère près.
 */
import { describe, expect, it } from "vitest";

import {
  MENTION_VERSION,
  MENTION_VERSION_CONTRESIGNATURE,
  mentionComplete,
  mentionCompleteContresignature,
} from "../mentions";

const P = {
  formationIntitule: "Formation test",
  jourLisible: "mercredi 10 juin 2026",
  demiJourneeLisible: "la matinée",
  horaires: "09:00-17:00",
  organisme: "Organisme test",
};
const COURANT =
  "Cette signature électronique vaut signature au sens de l'article 1366 du Code civil : elle identifie son auteur et permet de vérifier l'intégrité de ce qui est signé. Elle est horodatée et scellée par une empreinte cryptographique.";
/** Relevé avant la retouche. Ne jamais modifier. */
const FIGE =
  "Cette signature électronique vaut signature au sens de l'article 1366 du Code civil : elle identifie son auteur et garantit l'intégrité de ce qui est signé. Elle est horodatée et scellée par une empreinte cryptographique.";

describe("versions des mentions de la feuille de présence", () => {
  it("les versions courantes sont « v3 » et « cs-v2 »", () => {
    expect(MENTION_VERSION).toBe("v3");
    expect(MENTION_VERSION_CONTRESIGNATURE).toBe("cs-v2");
  });

  it.each([
    ["stagiaire", mentionComplete(P), mentionComplete(P, "v2")],
    [
      "contresignature",
      mentionCompleteContresignature(P),
      mentionCompleteContresignature(P, "cs-v1"),
    ],
  ])("%s : seul le bloc de valeur juridique change", (_nom, courant, ancien) => {
    expect(courant[1]).toBe(COURANT);
    expect(courant.join(" ")).not.toContain("garantit");
    expect(ancien[1]).toBe(FIGE);
    expect([ancien[0], ...ancien.slice(2)]).toEqual([courant[0], ...courant.slice(2)]);
  });
});
