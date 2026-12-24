/** Noms et clés du n° 3 : aucun en commun avec les n° 1 et 2 ; les clés d'avant ne bougent pas. */
import { describe, expect, it } from "vitest";

import { CONTRAT_V2_12_MARKDOWN } from "../../contrat-v2-12";
import { cleAvenantApporteur } from "../acceptation-regles";
import {
  PIECE_AVENANT_PAR_NOM,
  cleContratAvenant,
  cleContratDeLaLigne,
  cleContratRempliAvenant,
  nomsDesPieces,
} from "../noms-pieces";
import { texteContratCible } from "../pieces";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const SHA = "a".repeat(64);
const AT = new Date("2027-02-01T10:00:00Z");
const tout = (v: string) => [
  ...Object.values(nomsDesPieces(v)),
  cleAvenantApporteur(ID, SHA, AT, v),
  cleContratAvenant(ID, SHA, v),
];

describe("pièces du n° 3", () => {
  it("aucun nom ni aucune clé en commun entre n° 1, 2 et 3", () => {
    const tous = [...tout("2.8"), ...tout("2.11"), ...tout("2.12")];
    expect(new Set(tous).size).toBe(tous.length);
    expect(cleContratRempliAvenant(ID, SHA, "2.12")).not.toBe(cleContratRempliAvenant(ID, SHA));
    for (const n of Object.values(nomsDesPieces("2.12")))
      expect(PIECE_AVENANT_PAR_NOM[n]).toBeDefined();
  });

  it("les clés existantes sont inchangées", () => {
    const debut = `apporteurs/${ID}/`;
    const court = SHA.slice(0, 16);
    expect(cleContratAvenant(ID, SHA)).toBe(`${debut}contrat-2.8-${court}.pdf`);
    expect(cleContratAvenant(ID, SHA, "2.11")).toBe(`${debut}contrat-2.11-${court}.pdf`);
    expect(cleContratRempliAvenant(ID, SHA)).toBe(`${debut}contrat-2.11-rempli-${court}.pdf`);
    expect(cleAvenantApporteur(ID, SHA, AT)).toBe(
      `${debut}avenant-2.8-${AT.getTime()}-${SHA.slice(0, 8)}.pdf`,
    );
  });

  it("la ligne 2.12 rend le contrat 2.12 et sa clé remplie, quel que soit l'interrupteur", () => {
    expect(texteContratCible("2.12")).toBe(CONTRAT_V2_12_MARKDOWN);
    expect(
      cleContratDeLaLigne(ID, {
        texteContratSha256: SHA,
        versionCible: "2.12",
        preuve: { contratRempliSha256: SHA },
      }),
    ).toBe(cleContratRempliAvenant(ID, SHA, "2.12"));
  });
});
