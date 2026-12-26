// Ce que le règlement publié dit du contrat : lu dans le texte, jamais supposé. Textes INVENTÉS.
import { describe, expect, it } from "vitest";

import {
  reglementDuSansAvenant,
  reglementFermeAuRefus,
  reglementPaieEntrepriseFermee,
  reglementPeriodePersonnelle,
  reglementRegardeLaCommande,
} from "../contrat-primes-reglement";

describe("la prime est-elle due sans avenant ?", () => {
  it.each([
    ["règlement qui n'en parle pas", "Il faut un contrat en cours et une entreprise active.", true],
    ["dit que la prime reste due", "Sans l’avenant, la prime vous reste\ndue.", true],
    ["demande l'avenant", "Il faut avoir accepté l’avenant.", false],
    ["demande un contrat qui prévoit", "Si vos deux contrats prévoient ces primes.", false],
    ["contrat qui les prévoit", "Il faut un contrat qui prévoit les primes.", false],
    ["contrat qui doit les prévoir", "Votre contrat doit prévoir ces primes.", false],
    ["nouveau contrat", "Il faut avoir signé le nouveau contrat.", false],
    ["mandat", "Il faut nous avoir donné mandat de facturer.", false],
    ["pièces prévues par le contrat", "Il faut les pièces prévues par votre contrat.", true],
    ["comme le prévoit le contrat", "Versée comme le prévoit votre contrat.", true],
    ["cite une version du contrat", "Réservé à la version 9.9.", false],
    ["négation", "Sans avenant, la prime ne vous reste pas due.", false],
    ["vide", "  ", false],
    ["absent", undefined, false],
  ])("%s", (_cas, texte, attendu) => {
    expect(reglementDuSansAvenant(texte)).toBe(attendu);
  });
});

it("la période propre à chacun n'est lue que si le règlement l'écrit", () => {
  expect(reglementPeriodePersonnelle("Au plus tard le dernier de vos 90\njours.")).toBe(true);
  expect(reglementPeriodePersonnelle("Au plus tard le 31 janvier 2027.")).toBe(false);
  expect(reglementPeriodePersonnelle(undefined)).toBe(false);
});

it("les trois autres clauses ne valent que si elles sont écrites", () => {
  const texte =
    "Votre contrat doit être en cours le jour où le client signe la commande. Si vous avez refusé, avant la publication de ce règlement, l’avenant, ce challenge s’ouvre à son acceptation. La prime est versée même sans entreprise active.";
  for (const lire of [
    reglementFermeAuRefus,
    reglementPaieEntrepriseFermee,
    reglementRegardeLaCommande,
  ]) {
    expect(lire(texte)).toBe(true);
    expect(lire("Contrat en cours, entreprise active.")).toBe(false);
    expect(lire(undefined)).toBe(false);
  }
});
