/** Règles de délai des devis : chaque case du tableau de décision (REFONTE-465). */
import { describe, expect, it } from "vitest";

import { deciderRetractation, type EffectifConnu, type LieuSignature } from "./decision";

const EFFECTIFS: Record<string, EffectifConnu> = {
  zero: { effectif: 0, source: "saisie" },
  cinqSaisi: { effectif: 5, source: "saisie" },
  cinqInsee: { effectif: 3, source: "insee" },
  sixSaisi: { effectif: 6, source: "saisie" },
  sixSansSource: { effectif: 6, source: null },
  sixInsee: { effectif: 6, source: "insee" },
  neufInsee: { effectif: 9, source: "insee" },
  dixInsee: { effectif: 10, source: "insee" },
  inconnu: { effectif: null, source: null },
  negatif: { effectif: -1, source: "saisie" },
  decimal: { effectif: 5.5, source: "saisie" },
};

const NON = { protege: false, aConfirmer: false };
const OUI = { protege: true, aConfirmer: false };
const A_CONFIRMER = { protege: true, aConfirmer: true };

const TABLEAU: Array<[LieuSignature, Record<string, typeof NON>]> = [
  [
    "a_distance",
    {
      zero: NON,
      cinqSaisi: NON,
      cinqInsee: NON,
      sixSaisi: NON,
      sixSansSource: NON,
      sixInsee: NON,
      neufInsee: NON,
      dixInsee: NON,
      inconnu: NON,
      negatif: NON,
      decimal: NON,
    },
  ],
  ...(["sur_place", "inconnu"] as const).map(
    (lieu): [LieuSignature, Record<string, typeof NON>] => [
      lieu,
      {
        zero: OUI,
        cinqSaisi: OUI,
        cinqInsee: OUI,
        sixSaisi: NON,
        sixSansSource: NON,
        sixInsee: A_CONFIRMER,
        neufInsee: A_CONFIRMER,
        dixInsee: NON,
        inconnu: A_CONFIRMER,
        negatif: A_CONFIRMER,
        decimal: A_CONFIRMER,
      },
    ],
  ),
];

describe("deciderRetractation", () => {
  for (const [lieu, cases] of TABLEAU) {
    for (const [nom, attendu] of Object.entries(cases)) {
      it(`${lieu} × ${nom}`, () => {
        expect(deciderRetractation({ lieu, ...EFFECTIFS[nom]! })).toMatchObject(attendu);
      });
    }
  }

  it("sans réponse sur le lieu : même traitement que « je ne sais pas »", () => {
    expect(deciderRetractation({ lieu: null, effectif: 2, source: "saisie" })).toMatchObject({
      ...OUI,
      lieu: "inconnu",
    });
  });

  it("remis lors d'un rendez-vous : « sur place », quelle que soit la réponse", () => {
    expect(
      deciderRetractation({
        lieu: "a_distance",
        effectif: 2,
        source: "saisie",
        remisEnRendezVous: true,
      }),
    ).toMatchObject({ ...OUI, lieu: "sur_place" });
  });
});
